from app.core.config import get_settings
from app.services.ai.client import SarvamClient
from app.services.ai.exceptions import SarvamBadRequestError
from app.services.ai.schemas import TranslationResult

_BCP47_MAP: dict[str, str] = {
    "auto": "auto",
    "en": "en-IN",
    "en-in": "en-IN",
    "hi": "hi-IN",
    "hi-in": "hi-IN",
    "mr": "mr-IN",
    "mr-in": "mr-IN",
    "ta": "ta-IN",
    "ta-in": "ta-IN",
    "bn": "bn-IN",
    "bn-in": "bn-IN",
}


def normalize_bcp47(lang: str, *, allow_auto: bool = False) -> str:
    """Map short language codes (en, hi, mr) to Sarvam BCP-47 codes."""
    key = lang.strip().lower()
    mapped = _BCP47_MAP.get(key)
    if mapped is None or (mapped == "auto" and not allow_auto):
        raise SarvamBadRequestError(f"Unsupported language code: '{lang}'.")
    return mapped


class TranslationService:
    """Reusable translation service backed by Sarvam Mayura (`mayura:v1`)."""

    def __init__(self, client: SarvamClient | None = None) -> None:
        self._client = client or SarvamClient()
        self._model = get_settings().sarvam_translation_model

    async def translate(
        self,
        text: str,
        target_language: str,
        source_language: str = "auto",
        mode: str = "modern-colloquial",
    ) -> TranslationResult:
        """Translate text while returning original and translated text separately."""
        cleaned = text.strip()
        if not cleaned:
            raise SarvamBadRequestError("Text to translate cannot be empty.")
        if len(cleaned) > 1000:
            raise SarvamBadRequestError(
                "Translation input exceeds 1,000 character limit for mayura:v1."
            )

        src = normalize_bcp47(source_language, allow_auto=True)
        tgt = normalize_bcp47(target_language, allow_auto=False)

        if src == tgt:
            return TranslationResult(
                original_text=cleaned,
                translated_text=cleaned,
                source_language=src,
                target_language=tgt,
                model=self._model,
            )

        payload = {
            "input": cleaned,
            "source_language_code": src,
            "target_language_code": tgt,
            "model": self._model,
            "mode": mode,
        }
        data = await self._client.post_json("/translate", payload)
        translated = str(data.get("translated_text") or "").strip()
        if not translated:
            translated = cleaned

        detected_src = str(data.get("source_language_code") or src)
        return TranslationResult(
            original_text=cleaned,
            translated_text=translated,
            source_language=detected_src,
            target_language=tgt,
            model=self._model,
        )
