import asyncio
import logging
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pymongo.errors import DuplicateKeyError

from app.api.dependencies.ai import (
    get_chat_service,
    get_sarvam_control_service,
    get_speech_service,
    get_translation_service,
)
from app.api.dependencies.auth import (
    get_user_repository,
    require_customer,
    to_public_user,
)
from app.api.dependencies.repositories import (
    get_message_repository,
    get_notification_repository,
    get_ticket_repository,
)
from app.db.serialization import utc_now
from app.models.message import MessageChannel, MessageCreate, MessageDocument, SenderRole
from app.models.notification import NotificationCreate, NotificationDocument
from app.models.ticket import TicketCreate, TicketDocument, TicketPriority, TicketStatus
from app.models.user import UserPublic, UserUpdate
from app.repositories.message_repository import MessageRepository
from app.repositories.notification_repository import NotificationRepository
from app.repositories.ticket_repository import TicketRepository
from app.repositories.user_repository import UserRepository
from app.schemas.customer import (
    CustomerAiChatRequest,
    CustomerAiChatResponse,
    CustomerMessageCreateRequest,
    CustomerProfileUpdate,
    CustomerTicketCreateRequest,
    CustomerTicketListResponse,
    CustomerUiTranslateRequest,
    CustomerUiTranslateResponse,
    VoiceSpeakRequest,
    VoiceTranscribeResponse,
)
from app.services.ai.chat import ChatService
from app.services.ai.control import SarvamControlService
from app.services.ai.exceptions import SarvamServiceError
from app.services.ai.languages import LanguageCapability, SUPPORTED_LANGUAGES
from app.services.ai.prompts import CUSTOMER_SUPPORT_SYSTEM_PROMPT
from app.services.ai.schemas import ChatMessageInput
from app.services.ai.speech import SpeechService
from app.services.ai.translation import TranslationService
from app.services.ai.triage import classify_complaint
from app.services.assignment import AssignmentEngine

router = APIRouter(prefix="/api/v1/customer", tags=["Customer"])
logger = logging.getLogger(__name__)


async def _create_notification_safely(
    notification_repo: NotificationRepository, payload: NotificationCreate
) -> None:
    try:
        await notification_repo.create(payload)
    except Exception as exc:
        logger.warning("customer_notification_failed reason=%s", type(exc).__name__)


def _generate_ticket_code() -> str:
    return f"SS-{secrets.token_hex(3).upper()}"


async def _get_owned_ticket(
    ticket_id: str,
    customer_id: str,
    ticket_repo: TicketRepository,
) -> TicketDocument:
    ticket = await ticket_repo.get_by_id(ticket_id)
    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found.",
        )
    if ticket.customer_id != customer_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this ticket.",
        )
    return ticket


async def _create_ticket_with_unique_code(
    customer: UserPublic,
    title: str,
    description: str,
    order_ref: str | None,
    category: str,
    detected_language: str | None,
    ticket_repo: TicketRepository,
    priority: TicketPriority = TicketPriority.MEDIUM,
    required_skills: list[str] | None = None,
    ai_summary: str | None = None,
    confidence_score: float | None = None,
    classification_source: str = "manual",
    department: str = "general",
    required_qualifications: list[str] | None = None,
) -> TicketDocument:
    sla_deadline = utc_now() + timedelta(hours=24)
    language = (detected_language or customer.preferred_language).strip()

    for _ in range(3):
        ticket_payload = TicketCreate(
            ticket_code=_generate_ticket_code(),
            customer_id=customer.id,
            order_ref=order_ref.strip() if order_ref else None,
            title=title.strip(),
            description=description.strip(),
            detected_language=language,
            category=category.strip(),
            priority=priority,
            status=TicketStatus.OPEN,
            sla_deadline=sla_deadline,
            ai_summary=ai_summary,
            confidence_score=confidence_score,
            classification_source=classification_source,
            department=department,
            required_skills=required_skills or [],
            required_qualifications=required_qualifications or [],
        )
        try:
            return await ticket_repo.create(ticket_payload)
        except DuplicateKeyError:
            continue

    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Could not generate a unique ticket code. Please try again.",
    )


async def _auto_assign_if_supported(
    ticket: TicketDocument,
    user_repo: UserRepository,
    ticket_repo: TicketRepository,
    notification_repo: NotificationRepository,
) -> TicketDocument:
    if (
        hasattr(user_repo, "list_by_role")
        and hasattr(ticket_repo, "count_all")
        and hasattr(ticket_repo, "update")
    ):
        engine = AssignmentEngine(
            user_repo=user_repo,
            ticket_repo=ticket_repo,
            notification_repo=notification_repo,
        )
        return await engine.auto_assign(ticket)
    return ticket


_UI_TRANSLATION_CACHE: dict[tuple[str, str], str] = {}


@router.get("/languages", response_model=list[LanguageCapability])
async def list_supported_languages() -> list[LanguageCapability]:
    """Return capability-driven Sarvam AI supported languages."""
    return list(SUPPORTED_LANGUAGES)


@router.post("/translate-ui", response_model=CustomerUiTranslateResponse)
async def translate_customer_ui(
    payload: CustomerUiTranslateRequest,
    current_user: UserPublic = Depends(require_customer),
    translation_service: TranslationService = Depends(get_translation_service),
    control: SarvamControlService = Depends(get_sarvam_control_service),
) -> CustomerUiTranslateResponse:
    """Translate customer dashboard UI strings via Sarvam mayura:v1 with persistent caching."""
    target = payload.target_language.strip().lower()
    if target in {"en", "en-in"}:
        return CustomerUiTranslateResponse(
            target_language=payload.target_language,
            translations=dict(payload.strings),
            translated=True,
            partial_failure=False,
        )

    try:
        control.ensure_operation_enabled("translate")
    except SarvamServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    results: dict[str, str] = {}
    to_translate: list[tuple[str, str]] = []
    for key, text in payload.strings.items():
        cleaned = text.strip()
        if not cleaned:
            results[key] = text
            continue
        cached = _UI_TRANSLATION_CACHE.get((target, cleaned))
        if cached is not None:
            results[key] = cached
        else:
            to_translate.append((key, cleaned))

    partial_failure = False
    if to_translate:
        try:
            await control.check_rate_limit(
                user_id=current_user.id,
                operation="translate",
                units=1,
            )
            batch_input = {k: txt for k, txt in to_translate}
            batch_translated, partial_failure = await translation_service.translate_batch(
                batch_input,
                target_language=target,
                source_language="en",
            )
            for k, src_text in to_translate:
                val = batch_translated.get(k, src_text)
                results[k] = val
                if val != src_text:
                    _UI_TRANSLATION_CACHE[(target, src_text)] = val
        except SarvamServiceError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    any_translated = any(
        results.get(k) != v for k, v in payload.strings.items()
    )
    return CustomerUiTranslateResponse(
        target_language=payload.target_language,
        translations=results,
        translated=any_translated or not partial_failure,
        partial_failure=partial_failure,
    )


@router.get("/profile", response_model=UserPublic)
async def get_customer_profile(
    current_user: UserPublic = Depends(require_customer),
) -> UserPublic:
    """Return the authenticated customer's profile."""
    return current_user


@router.patch("/profile", response_model=UserPublic)
async def update_customer_profile(
    payload: CustomerProfileUpdate,
    current_user: UserPublic = Depends(require_customer),
    user_repo: UserRepository = Depends(get_user_repository),
) -> UserPublic:
    """Update the authenticated customer's own name or preferred language."""
    updates = UserUpdate(
        full_name=payload.full_name.strip() if payload.full_name else None,
        preferred_language=(
            payload.preferred_language.strip()
            if payload.preferred_language
            else None
        ),
        spoken_language=(
            payload.spoken_language.strip()
            if payload.spoken_language
            else None
        ),
    )
    updated = await user_repo.update(current_user.id, updates)
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer profile not found.",
        )
    return to_public_user(updated)


@router.post(
    "/tickets",
    response_model=TicketDocument,
    status_code=status.HTTP_201_CREATED,
)
async def create_customer_ticket(
    payload: CustomerTicketCreateRequest,
    current_user: UserPublic = Depends(require_customer),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    user_repo: UserRepository = Depends(get_user_repository),
    notification_repo: NotificationRepository = Depends(
        get_notification_repository
    ),
    chat_service: ChatService = Depends(get_chat_service),
    control: SarvamControlService = Depends(get_sarvam_control_service),
) -> TicketDocument:
    """Create, classify, and auto-assign a new customer support ticket with idempotency."""
    idem_key = (
        f"{payload.title.strip().lower()}|{payload.description.strip().lower()}|"
        f"{payload.category}|{payload.order_ref or ''}"
    )
    existing_id = await control.check_and_record_idempotency(
        user_id=current_user.id,
        scope="ticket_create",
        key_material=idem_key,
    )
    if existing_id and existing_id != "cached":
        existing_ticket = await ticket_repo.get_by_id(existing_id)
        if existing_ticket is not None:
            return existing_ticket

    triage = await classify_complaint(
        title=payload.title,
        description=payload.description,
        chat_service=chat_service,
        preferred_category=payload.category,
        control=control,
        user_id=current_user.id,
    )
    ticket = await _create_ticket_with_unique_code(
        customer=current_user,
        title=payload.title,
        description=payload.description,
        order_ref=payload.order_ref,
        category=triage.category,
        detected_language=payload.detected_language,
        ticket_repo=ticket_repo,
        priority=triage.priority,
        required_skills=triage.required_skills,
        ai_summary=triage.summary,
        confidence_score=triage.confidence_score,
        classification_source=triage.classification_source,
        department=triage.department,
        required_qualifications=triage.required_qualifications,
    )
    await _create_notification_safely(
        notification_repo,
        NotificationCreate(
            user_id=current_user.id,
            message=(
                f"Support ticket {ticket.ticket_code} has been created "
                f"for '{ticket.title}'."
            ),
            notification_type="ticket_created",
        ),
    )
    ticket = await _auto_assign_if_supported(
        ticket, user_repo, ticket_repo, notification_repo
    )
    await control.save_idempotency(
        user_id=current_user.id,
        scope="ticket_create",
        key_material=idem_key,
        resource_id=ticket.id,
    )
    return ticket


@router.get("/tickets", response_model=CustomerTicketListResponse)
async def list_customer_tickets(
    ticket_status: TicketStatus | None = Query(default=None, alias="status"),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: UserPublic = Depends(require_customer),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> CustomerTicketListResponse:
    """List tickets owned by the authenticated customer with pagination and status filtering."""
    items = await ticket_repo.list_by_customer(
        customer_id=current_user.id,
        status=ticket_status,
        skip=skip,
        limit=limit,
    )
    total = await ticket_repo.count_by_customer(
        customer_id=current_user.id,
        status=ticket_status,
    )
    return CustomerTicketListResponse(
        items=items,
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get("/tickets/{ticket_id}", response_model=TicketDocument)
async def get_customer_ticket(
    ticket_id: str,
    current_user: UserPublic = Depends(require_customer),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> TicketDocument:
    """Retrieve a single ticket owned by the authenticated customer."""
    return await _get_owned_ticket(ticket_id, current_user.id, ticket_repo)


@router.get(
    "/tickets/{ticket_id}/messages",
    response_model=list[MessageDocument],
)
async def list_ticket_messages(
    ticket_id: str,
    current_user: UserPublic = Depends(require_customer),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
) -> list[MessageDocument]:
    """List conversation messages for a ticket owned by the customer."""
    ticket = await _get_owned_ticket(ticket_id, current_user.id, ticket_repo)
    return await message_repo.list_by_ticket(ticket.id)


@router.post(
    "/tickets/{ticket_id}/messages",
    response_model=MessageDocument,
    status_code=status.HTTP_201_CREATED,
)
async def create_ticket_message(
    ticket_id: str,
    payload: CustomerMessageCreateRequest,
    current_user: UserPublic = Depends(require_customer),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
) -> MessageDocument:
    """Persist a customer message on an owned ticket without fabricating AI replies."""
    ticket = await _get_owned_ticket(ticket_id, current_user.id, ticket_repo)
    message_payload = MessageCreate(
        ticket_id=ticket.id,
        sender_role=SenderRole.CUSTOMER,
        sender_id=current_user.id,
        original_text=payload.original_text.strip(),
        language=(payload.language or current_user.preferred_language).strip(),
        channel=payload.channel,
    )
    return await message_repo.create(message_payload)


@router.get("/notifications", response_model=list[NotificationDocument])
async def list_customer_notifications(
    unread_only: bool = Query(default=False),
    current_user: UserPublic = Depends(require_customer),
    notification_repo: NotificationRepository = Depends(
        get_notification_repository
    ),
) -> list[NotificationDocument]:
    """List notifications belonging to the authenticated customer."""
    return await notification_repo.list_by_user(
        user_id=current_user.id,
        unread_only=unread_only,
    )


@router.patch(
    "/notifications/{notification_id}/read",
    response_model=NotificationDocument,
)
async def mark_notification_read(
    notification_id: str,
    current_user: UserPublic = Depends(require_customer),
    notification_repo: NotificationRepository = Depends(
        get_notification_repository
    ),
) -> NotificationDocument:
    """Mark one of the authenticated customer's notifications as read."""
    notification = await notification_repo.get_by_id(notification_id)
    if notification is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )
    if notification.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to modify this notification.",
        )
    updated = await notification_repo.mark_as_read(notification_id)
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )
    return updated


@router.post("/ai-chat", response_model=CustomerAiChatResponse)
async def customer_ai_chat_intake(
    payload: CustomerAiChatRequest,
    current_user: UserPublic = Depends(require_customer),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    user_repo: UserRepository = Depends(get_user_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
    notification_repo: NotificationRepository = Depends(
        get_notification_repository
    ),
    chat_service: ChatService = Depends(get_chat_service),
    translation_service: TranslationService = Depends(get_translation_service),
    control: SarvamControlService = Depends(get_sarvam_control_service),
) -> CustomerAiChatResponse:
    """Persist customer message, generate Sarvam 105B reply, translate only if needed, and persist AI reply."""
    try:
        control.ensure_operation_enabled("chat")
        await control.check_rate_limit(user_id=current_user.id, operation="chat")
    except SarvamServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    language = (
        payload.preferred_language or current_user.preferred_language
    ).strip()
    spoken_language = (
        payload.spoken_language or current_user.spoken_language
    ).strip()

    # Fail fast only when no ticket exists yet so we never create duplicate orphan tickets.
    if payload.ticket_id is None:
        active_key = getattr(getattr(chat_service, "_client", None), "api_key", None)
        if active_key is None:
            active_key = getattr(getattr(chat_service, "_client", None), "_api_key", None)
        if active_key is not None and not str(active_key).strip():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI assistant is not configured yet. Please add a Sarvam API key to enable live replies.",
            )

    if payload.ticket_id is not None:
        ticket = await _get_owned_ticket(
            payload.ticket_id, current_user.id, ticket_repo
        )
    else:
        snippet = payload.message.strip()[:80]
        title = snippet if len(snippet) >= 3 else "Customer Support Inquiry"
        triage = await classify_complaint(
            title=title,
            description=payload.message.strip(),
            chat_service=chat_service,
            control=control,
            user_id=current_user.id,
        )
        ticket = await _create_ticket_with_unique_code(
            customer=current_user,
            title=title,
            description=payload.message.strip(),
            order_ref=None,
            category=triage.category,
            detected_language=language,
            ticket_repo=ticket_repo,
            priority=triage.priority,
            required_skills=triage.required_skills,
            ai_summary=triage.summary,
            confidence_score=triage.confidence_score,
            classification_source=triage.classification_source,
            department=triage.department,
            required_qualifications=triage.required_qualifications,
        )
        await _create_notification_safely(
            notification_repo,
            NotificationCreate(
                user_id=current_user.id,
                message=(
                    f"Support ticket {ticket.ticket_code} has been created "
                    "via AI Assistant."
                ),
                notification_type="ticket_created",
            ),
        )
        ticket = await _auto_assign_if_supported(
            ticket, user_repo, ticket_repo, notification_repo
        )

    cleaned_message = payload.message.strip()
    prior_messages = await message_repo.list_by_ticket(ticket.id, limit=20)

    # Avoid duplicate customer message persistence when retrying after a transient AI failure.
    last_message = prior_messages[-1] if prior_messages else None
    is_duplicate_retry = (
        last_message is not None
        and last_message.sender_role == SenderRole.CUSTOMER
        and last_message.original_text == cleaned_message
    )

    if is_duplicate_retry and last_message is not None:
        persisted_customer = last_message
        history_source = prior_messages[-10:]
    else:
        persisted_customer = await message_repo.create(
            MessageCreate(
                ticket_id=ticket.id,
                sender_role=SenderRole.CUSTOMER,
                sender_id=current_user.id,
                original_text=cleaned_message,
                language=language,
                channel=MessageChannel.CHAT,
            )
        )
        history_source = [
            *prior_messages[-9:],
            persisted_customer,
        ]

    history = [
        ChatMessageInput(
            role="assistant" if m.sender_role in {SenderRole.AI, SenderRole.EMPLOYEE} else "user",
            content=(
                f"[Support Agent] {m.original_text}"
                if m.sender_role == SenderRole.EMPLOYEE
                else m.original_text
            ),
        )
        for m in history_source
    ]

    contextual_prompt = (
        f"{CUSTOMER_SUPPORT_SYSTEM_PROMPT}\n\n"
        f"Verified Ticket Context:\n"
        f"- Ticket Code: {ticket.ticket_code}\n"
        f"- Status: {ticket.status.value}\n"
        f"- Category: {ticket.category}\n"
        f"- Order Reference: {ticket.order_ref or 'Not provided'}\n"
        f"- Customer Preferred Language: {language}\n"
        f"- Reply clearly in concise English (under 900 characters) so the translation layer can localize cleanly if needed."
    )

    try:
        chat_result = await chat_service.generate_reply(
            system_prompt=contextual_prompt,
            history=history,
        )
        reply_text = chat_result.content
        translated_text: str | None = None

        if language.lower() not in {"en", "en-in"}:
            source_for_translation = chat_result.content[:950]
            translation = await translation_service.translate(
                text=source_for_translation,
                target_language=language,
                source_language="en",
            )
            translated_text = translation.translated_text
            reply_text = translation.translated_text
    except SarvamServiceError as exc:
        detail = (
            "AI assistant is temporarily unavailable. Please try again shortly."
            if "SARVAM_API_KEY" in exc.message
            else exc.message
        )
        raise HTTPException(
            status_code=exc.status_code,
            detail=detail,
        ) from exc

    persisted_ai = await message_repo.create(
        MessageCreate(
            ticket_id=ticket.id,
            sender_role=SenderRole.AI,
            sender_id=None,
            original_text=chat_result.content,
            translated_text=translated_text,
            language=language,
            channel=MessageChannel.CHAT,
        )
    )

    return CustomerAiChatResponse(
        status="completed",
        ai_integrated=True,
        ticket_id=ticket.id,
        persisted_message=persisted_customer,
        ai_message=persisted_ai,
        reply_text=reply_text,
        language=language,
        model=chat_result.model,
    )


@router.post("/voice/transcribe", response_model=VoiceTranscribeResponse)
async def transcribe_customer_voice(
    file: UploadFile = File(...),
    language_code: str | None = Form(default=None),
    current_user: UserPublic = Depends(require_customer),
    speech_service: SpeechService = Depends(get_speech_service),
    control: SarvamControlService = Depends(get_sarvam_control_service),
) -> VoiceTranscribeResponse:
    """Transcribe uploaded customer audio via Sarvam Saaras v4."""
    audio_bytes = await file.read()
    try:
        control.ensure_operation_enabled("stt")
        await control.check_rate_limit(user_id=current_user.id, operation="stt")
        result = await speech_service.transcribe(
            audio_bytes=audio_bytes,
            filename=file.filename or "audio.wav",
            content_type=file.content_type,
            language_code=language_code,
        )
    except SarvamServiceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc

    return VoiceTranscribeResponse(
        transcript=result.transcript,
        detected_language=result.detected_language,
        model=result.model,
    )


@router.post("/voice/speak")
async def synthesize_customer_voice(
    payload: VoiceSpeakRequest,
    current_user: UserPublic = Depends(require_customer),
    speech_service: SpeechService = Depends(get_speech_service),
    control: SarvamControlService = Depends(get_sarvam_control_service),
) -> Response:
    """Synthesize customer response audio via Sarvam Bulbul v4 Flash with per-user cache."""
    try:
        control.ensure_operation_enabled("tts")
        await control.check_rate_limit(user_id=current_user.id, operation="tts")
        result = await speech_service.speak(
            text=payload.text,
            language_code=payload.language_code,
            speaker=payload.speaker,
            user_id=current_user.id,
        )
    except SarvamServiceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc

    return Response(content=result.audio_bytes, media_type=result.content_type)
