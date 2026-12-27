import base64
import os
import tempfile

from app.core.config import get_settings
from app.services.ai.client import SarvamClient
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

    def __init__(self, client: SarvamClient | None = None) -> None:
        settings = get_settings()
        self._client = client or SarvamClient()
        self._stt_model = settings.sarvam_stt_model
        self._tts_model = settings.sarvam_tts_model

    async def transcribe(
        self,
        audio_bytes: bytes,
        filename: str,
        content_type: str | None,
        language_code: str | None = None,
    ) -> TranscriptionResult:
        """Transcribe audio using temporary file cleanup and Saaras v4."""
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
                )
        finally:
            if temp_path and os.path.exists(temp_path):
                os.remove(temp_path)

        transcript = str(data.get("transcript") or "").strip()
        detected_lang = data.get("language_code")
        return TranscriptionResult(
            transcript=transcript,
            detected_language=str(detected_lang) if detected_lang else None,
            model=self._stt_model,
        )

    async def speak(
        self,
        text: str,
        language_code: str = "en",
        speaker: str = "shubh",
    ) -> SpeechSynthesisResult:
        """Synthesize speech audio bytes via Bulbul v4 Flash."""
        cleaned = text.strip()
        if not cleaned:
            raise SarvamBadRequestError("Text for speech synthesis cannot be empty.")
        if len(cleaned) > MAX_TTS_TEXT_LENGTH:
            raise SarvamBadRequestError(
                f"Text exceeds maximum length of {MAX_TTS_TEXT_LENGTH} characters."
            )

        target_bcp47 = normalize_bcp47(language_code, allow_auto=False)
        payload = {
            "text": cleaned,
            "target_language_code": target_bcp47,
            "model": self._tts_model,
            "speaker": speaker.strip() or "shubh",
        }
        data = await self._client.post_json("/text-to-speech", payload)
        audios = data.get("audios") or []
        if not audios or not isinstance(audios, list):
            raise SarvamProviderError("Sarvam TTS returned no audio output.")

        try:
            audio_bytes = base64.b64decode(audios[0], validate=True)
        except Exception as exc:
            raise SarvamProviderError("Invalid audio encoding from Sarvam TTS.") from exc

        return SpeechSynthesisResult(
            audio_bytes=audio_bytes,
            content_type="audio/wav",
            language_code=target_bcp47,
            speaker=payload["speaker"],
            model=self._tts_model,
        )
