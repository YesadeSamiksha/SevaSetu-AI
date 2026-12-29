import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from pydantic import EmailStr
from pymongo.errors import DuplicateKeyError

from app.api.dependencies.ai import (
    get_chat_service,
    get_sarvam_control_service,
    get_speech_service,
    get_translation_service,
)
from app.core.config import get_settings
from app.api.dependencies.auth import get_user_repository
from app.api.dependencies.repositories import (
    get_message_repository,
    get_ticket_repository,
)
from app.core.security import hash_password
from app.db.serialization import utc_now
from app.models.message import MessageChannel, MessageCreate, MessageDocument, SenderRole
from app.models.ticket import TicketCreate, TicketDocument, TicketPriority, TicketStatus
from app.models.user import PublicRegistrationRole, UserCreate, UserInDB
from app.repositories.message_repository import MessageRepository
from app.repositories.ticket_repository import TicketRepository
from app.repositories.user_repository import UserRepository
from app.schemas.customer import VoiceTranscribeResponse
from app.schemas.widget import (
    WidgetChatRequest,
    WidgetChatResponse,
    WidgetCustomerSummary,
    WidgetIdentifyRequest,
    WidgetIdentifyResponse,
)
from app.services.ai.chat import ChatService
from app.services.ai.control import SarvamControlService
from app.services.ai.exceptions import SarvamServiceError
from app.services.ai.prompts import CUSTOMER_SUPPORT_SYSTEM_PROMPT
from app.services.ai.schemas import ChatMessageInput
from app.services.ai.speech import MAX_AUDIO_FILE_BYTES, SpeechService
from app.services.ai.translation import TranslationService

router = APIRouter(prefix="/api/v1/widget", tags=["Widget"])

_ESCALATION_KEYWORDS = ("escalat", "human", "specialist", "agent", "manager")


def _extract_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        first_ip = forwarded.split(",")[0].strip()
        if first_ip:
            return first_ip[:64]
    if request.client and request.client.host:
        return request.client.host[:64]
    return "unknown"


def _generate_ticket_code() -> str:
    return f"SS-{secrets.token_hex(3).upper()}"


def _needs_human_escalation(user_text: str, ai_text: str) -> bool:
    combined = f"{user_text}\n{ai_text}".lower()
    return any(keyword in combined for keyword in _ESCALATION_KEYWORDS)


def _to_customer_summary(user: UserInDB) -> WidgetCustomerSummary:
    return WidgetCustomerSummary(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        preferred_language=user.preferred_language,
    )


async def _get_or_create_widget_customer(
    full_name: str,
    email: str,
    user_repo: UserRepository,
) -> tuple[UserInDB, bool]:
    existing = await user_repo.get_by_email(email)
    if existing is not None:
        return existing, True

    user_payload = UserCreate(
        full_name=full_name.strip(),
        email=email,
        password_hash=hash_password(secrets.token_urlsafe(32)),
        role=PublicRegistrationRole.CUSTOMER,
        preferred_language="en",
    )
    try:
        created = await user_repo.create(user_payload)
        return created, False
    except DuplicateKeyError:
        fetched = await user_repo.get_by_email(email)
        if fetched is not None:
            return fetched, True
        raise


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
    customer: UserInDB,
    title: str,
    description: str,
    order_ref: str | None,
    category: str,
    detected_language: str,
    ticket_repo: TicketRepository,
) -> TicketDocument:
    sla_deadline = utc_now() + timedelta(hours=24)

    for _ in range(3):
        ticket_payload = TicketCreate(
            ticket_code=_generate_ticket_code(),
            customer_id=customer.id,
            order_ref=order_ref.strip() if order_ref else None,
            title=title.strip(),
            description=description.strip(),
            detected_language=detected_language,
            category=category.strip() or "general",
            priority=TicketPriority.MEDIUM,
            status=TicketStatus.OPEN,
            sla_deadline=sla_deadline,
        )
        try:
            return await ticket_repo.create(ticket_payload)
        except DuplicateKeyError:
            continue

    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Could not generate a unique ticket code. Please try again.",
    )


@router.post("/identify", response_model=WidgetIdentifyResponse)
async def identify_widget_customer(
    payload: WidgetIdentifyRequest,
    request: Request,
    user_repo: UserRepository = Depends(get_user_repository),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    control: SarvamControlService = Depends(get_sarvam_control_service),
) -> WidgetIdentifyResponse:
    """Identify an existing customer by email or create a guest customer record."""
    client_ip = _extract_client_ip(request)
    try:
        await control.check_rate_limit(
            user_id=f"widget_ip:{client_ip}",
            operation="chat",
            limit_override=max(20, get_settings().sarvam_widget_ip_rate_limit * 2),
        )
    except SarvamServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    customer, is_returning = await _get_or_create_widget_customer(
        full_name=payload.full_name,
        email=str(payload.email),
        user_repo=user_repo,
    )
    tickets = await ticket_repo.list_by_customer(
        customer_id=customer.id,
        skip=0,
        limit=100,
    )
    return WidgetIdentifyResponse(
        customer=_to_customer_summary(customer),
        is_returning=is_returning,
        tickets=tickets,
    )


@router.get("/tickets", response_model=list[TicketDocument])
async def list_widget_tickets(
    email: EmailStr = Query(...),
    user_repo: UserRepository = Depends(get_user_repository),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> list[TicketDocument]:
    """List tickets for the given email sorted newest first (empty list if unknown)."""
    customer = await user_repo.get_by_email(str(email))
    if customer is None:
        return []
    return await ticket_repo.list_by_customer(
        customer_id=customer.id,
        skip=0,
        limit=100,
    )


@router.get(
    "/tickets/{ticket_id}/messages",
    response_model=list[MessageDocument],
)
async def list_widget_ticket_messages(
    ticket_id: str,
    email: EmailStr = Query(...),
    user_repo: UserRepository = Depends(get_user_repository),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
) -> list[MessageDocument]:
    """Return messages for a ticket owned by the given email's customer."""
    customer = await user_repo.get_by_email(str(email))
    if customer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found.",
        )
    ticket = await _get_owned_ticket(ticket_id, customer.id, ticket_repo)
    return await message_repo.list_by_ticket(ticket.id, limit=100)


@router.post("/chat", response_model=WidgetChatResponse)
async def widget_ai_chat(
    payload: WidgetChatRequest,
    request: Request,
    user_repo: UserRepository = Depends(get_user_repository),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
    chat_service: ChatService = Depends(get_chat_service),
    translation_service: TranslationService = Depends(get_translation_service),
    control: SarvamControlService = Depends(get_sarvam_control_service),
) -> WidgetChatResponse:
    """No-login widget AI chat creating/reusing customer & ticket with live reply and translation."""
    client_ip = _extract_client_ip(request)
    try:
        control.ensure_operation_enabled("chat")
        await control.check_rate_limit(
            user_id=f"widget_ip:{client_ip}",
            operation="chat",
            limit_override=get_settings().sarvam_widget_ip_rate_limit,
        )
    except SarvamServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    # Fail fast before creating guest accounts/tickets if AI key is missing.
    if payload.ticket_id is None:
        active_key = getattr(getattr(chat_service, "_client", None), "api_key", None)
        if active_key is None:
            active_key = getattr(getattr(chat_service, "_client", None), "_api_key", None)
        if active_key is not None and not str(active_key).strip():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI assistant is temporarily unavailable. Please try again shortly.",
            )

    customer, is_returning = await _get_or_create_widget_customer(
        full_name=payload.full_name,
        email=str(payload.email),
        user_repo=user_repo,
    )
    language = (
        payload.preferred_language or customer.preferred_language or "en"
    ).strip()

    cleaned_message = payload.message.strip()
    if payload.ticket_id is not None:
        ticket = await _get_owned_ticket(
            payload.ticket_id, customer.id, ticket_repo
        )
    else:
        snippet = cleaned_message[:80]
        ticket = await _create_ticket_with_unique_code(
            customer=customer,
            title=snippet if len(snippet) >= 3 else "Customer Support Inquiry",
            description=cleaned_message,
            order_ref=payload.order_ref,
            category=payload.category or "general",
            detected_language=language,
            ticket_repo=ticket_repo,
        )

    prior_messages = await message_repo.list_by_ticket(ticket.id, limit=20)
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
                sender_id=customer.id,
                original_text=cleaned_message,
                language=language,
                channel=MessageChannel.CHAT,
            )
        )
        history_source = [*prior_messages[-9:], persisted_customer]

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

    phone_line = (
        f"- Customer Phone: {payload.phone.strip()}\n"
        if payload.phone and payload.phone.strip()
        else ""
    )
    order_ref_value = (
        payload.order_ref.strip()
        if payload.order_ref and payload.order_ref.strip()
        else (ticket.order_ref or "Not provided")
    )
    contextual_prompt = (
        f"{CUSTOMER_SUPPORT_SYSTEM_PROMPT}\n\n"
        f"Verified Ticket Context:\n"
        f"- Ticket Code: {ticket.ticket_code}\n"
        f"- Status: {ticket.status.value}\n"
        f"- Category: {ticket.category}\n"
        f"- Order Reference: {order_ref_value}\n"
        f"{phone_line}"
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

    needs_human = _needs_human_escalation(cleaned_message, chat_result.content)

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

    return WidgetChatResponse(
        status="completed",
        ticket_id=ticket.id,
        ticket_code=ticket.ticket_code,
        ticket_status=ticket.status.value,
        customer_id=customer.id,
        is_returning=is_returning,
        persisted_message=persisted_customer,
        ai_message=persisted_ai,
        reply_text=reply_text,
        language=language,
        model=chat_result.model,
        needs_human=needs_human,
    )


@router.post("/voice/transcribe", response_model=VoiceTranscribeResponse)
async def transcribe_widget_voice(
    request: Request,
    file: UploadFile = File(...),
    language_code: str | None = Form(default=None),
    speech_service: SpeechService = Depends(get_speech_service),
    control: SarvamControlService = Depends(get_sarvam_control_service),
) -> VoiceTranscribeResponse:
    """Public speech-to-text transcription endpoint for the no-login widget."""
    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit():
        if int(content_length) > MAX_AUDIO_FILE_BYTES + 4096:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail="Audio file exceeds maximum size of 10 MB.",
            )

    client_ip = _extract_client_ip(request)
    try:
        control.ensure_operation_enabled("stt")
        await control.check_rate_limit(
            user_id=f"widget_ip:{client_ip}",
            operation="stt",
            limit_override=get_settings().sarvam_widget_ip_rate_limit,
        )
    except SarvamServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    audio_bytes = await file.read()
    if len(audio_bytes) > MAX_AUDIO_FILE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Audio file exceeds maximum size of 10 MB.",
        )
    try:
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
