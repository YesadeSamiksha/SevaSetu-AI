import base64
import os
import tempfile
import time

from app.core.config import get_settings
from app.services.ai.client import SarvamClient
from app.services.ai.control import SarvamControlService
from app.services.ai.exceptions import (
    SarvamBadRequestError,
    SarvamProviderError,
)
from app.services.ai.schemas import SpeechSynthesisResult, TranscriptionResult
from app.services.ai.translation import normalize_bcp47

ALLOWED_AUDIO_MIME_TYPES = frozenset(
    {
        "audio/wav",
        "audio/x-wav",
        "audio/wave",
        "audio/mpeg",
        "audio/mp3",
        "audio/ogg",
        "audio/webm",
        "audio/flac",
        "audio/mp4",
        "audio/m4a",
        "audio/aac",
    }
)
MAX_AUDIO_FILE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_TTS_TEXT_LENGTH = 1500


class SpeechService:
    """Speech-to-Text (`saaras:v4`) and Text-to-Speech (`bulbul:v4-flash`) service."""

    def __init__(
        self,
        client: SarvamClient | None = None,
        control: SarvamControlService | None = None,
    ) -> None:
        settings = get_settings()
        self._client = client or SarvamClient()
        self._stt_model = settings.sarvam_stt_model
        self._tts_model = settings.sarvam_tts_model
        self._control = control or SarvamControlService()

    async def transcribe(
        self,
        audio_bytes: bytes,
        filename: str,
        content_type: str | None,
        language_code: str | None = None,
    ) -> TranscriptionResult:
        """Transcribe audio using temporary file cleanup and Saaras v4."""
        self._control.ensure_operation_enabled("stt")
        mime = (content_type or "").split(";")[0].strip().lower()
        if mime not in ALLOWED_AUDIO_MIME_TYPES:
            raise SarvamBadRequestError(
                f"Unsupported audio MIME type: '{content_type or 'unknown'}'."
            )
        if not audio_bytes:
            raise SarvamBadRequestError("Audio file cannot be empty.")
        if len(audio_bytes) > MAX_AUDIO_FILE_BYTES:
            raise SarvamBadRequestError(
                "Audio file exceeds maximum size of 10 MB."
            )

        form_data: dict[str, str] = {
            "model": self._stt_model,
            "mode": "transcribe",
        }
        if language_code and language_code.strip().lower() not in {"", "auto", "unknown"}:
            form_data["language_code"] = normalize_bcp47(language_code)
        else:
            form_data["language_code"] = "unknown"

        suffix = os.path.splitext(filename or "audio.wav")[1] or ".wav"
        temp_path: str | None = None
        started = time.perf_counter()
        try:
            with tempfile.NamedTemporaryFile(
                delete=False, suffix=suffix
            ) as tmp:
                tmp.write(audio_bytes)
                temp_path = tmp.name

            with open(temp_path, "rb") as audio_handle:
                files = {
                    "file": (
                        os.path.basename(filename or f"audio{suffix}"),
                        audio_handle,
                        mime,
                    )
                }
                data = await self._client.post_multipart(
                    "/speech-to-text",
                    data=form_data,
                    files=files,
                    allow_status_retries=False,
                )
        except Exception:
            await self._control.record_usage(
                operation="stt",
                model=self._stt_model,
                duration_ms=(time.perf_counter() - started) * 1000,
                status="error",
                cache_hit=False,
                retry_count=self._client.last_retry_count,
            )
            raise
        finally:
            if temp_path and os.path.exists(temp_path):
                os.remove(temp_path)

        transcript = str(data.get("transcript") or "").strip()
        detected_lang = data.get("language_code")
        audio_duration = data.get("duration") or data.get("audio_duration")
        await self._control.record_usage(
            operation="stt",
            model=self._stt_model,
            duration_ms=(time.perf_counter() - started) * 1000,
            status="success",
            cache_hit=False,
            retry_count=self._client.last_retry_count,
            audio_seconds=float(audio_duration) if audio_duration is not None else None,
        )
        return TranscriptionResult(
            transcript=transcript,
            detected_language=str(detected_lang) if detected_lang else None,
            model=self._stt_model,
        )

    async def speak(
        self,
        text: str,
        language_code: str = "en",
        speaker: str = "aayan_hi_conversational",
        user_id: str | None = None,
    ) -> SpeechSynthesisResult:
        """Synthesize speech audio bytes via Bulbul v4 Flash with per-user caching."""
        self._control.ensure_operation_enabled("tts")
        cleaned = text.strip()
        if not cleaned:
            raise SarvamBadRequestError("Text for speech synthesis cannot be empty.")
        if len(cleaned) > MAX_TTS_TEXT_LENGTH:
            raise SarvamBadRequestError(
                f"Text exceeds maximum length of {MAX_TTS_TEXT_LENGTH} characters."
            )

        target_bcp47 = normalize_bcp47(language_code, allow_auto=False)
        chosen_speaker = speaker.strip() or "aayan_hi_conversational"

        if user_id:
            cached_audio = await self._control.get_cached_tts(
                user_id=user_id,
                text=cleaned,
                language_code=target_bcp47,
                speaker=chosen_speaker,
            )
            if cached_audio is not None:
                await self._control.record_usage(
                    operation="tts",
                    model=self._tts_model,
                    duration_ms=0.0,
                    status="success",
                    cache_hit=True,
                    char_count=len(cleaned),
                )
                return SpeechSynthesisResult(
                    audio_bytes=cached_audio,
                    content_type="audio/wav",
                    language_code=target_bcp47,
                    speaker=chosen_speaker,
                    model=self._tts_model,
                )

        payload = {
            "text": cleaned,
            "target_language_code": target_bcp47,
            "model": self._tts_model,
            "speaker": chosen_speaker,
        }
        started = time.perf_counter()
        try:
            data = await self._client.post_json(
                "/text-to-speech",
                payload,
                allow_status_retries=False,
            )
        except Exception:
            await self._control.record_usage(
                operation="tts",
                model=self._tts_model,
                duration_ms=(time.perf_counter() - started) * 1000,
                status="error",
                cache_hit=False,
                retry_count=self._client.last_retry_count,
                char_count=len(cleaned),
            )
            raise

        audios = data.get("audios") or []
        if not audios or not isinstance(audios, list):
            await self._control.record_usage(
                operation="tts",
                model=self._tts_model,
                duration_ms=(time.perf_counter() - started) * 1000,
                status="error",
                cache_hit=False,
                retry_count=self._client.last_retry_count,
                char_count=len(cleaned),
            )
            raise SarvamProviderError("Sarvam TTS returned no audio output.")

        try:
            audio_bytes = base64.b64decode(audios[0], validate=True)
        except Exception as exc:
            raise SarvamProviderError("Invalid audio encoding from Sarvam TTS.") from exc

        if user_id:
            await self._control.set_cached_tts(
                user_id=user_id,
                text=cleaned,
                language_code=target_bcp47,
                speaker=chosen_speaker,
                audio_bytes=audio_bytes,
            )

        await self._control.record_usage(
            operation="tts",
            model=self._tts_model,
            duration_ms=(time.perf_counter() - started) * 1000,
            status="success",
            cache_hit=False,
            retry_count=self._client.last_retry_count,
            char_count=len(cleaned),
        )

        return SpeechSynthesisResult(
            audio_bytes=audio_bytes,
            content_type="audio/wav",
            language_code=target_bcp47,
            speaker=chosen_speaker,
            model=self._tts_model,
        )
