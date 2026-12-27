import time

from app.core.config import get_settings
from app.services.ai.client import SarvamClient
from app.services.ai.control import SarvamControlService
from app.services.ai.exceptions import SarvamBadRequestError, SarvamServiceError
from app.services.ai.languages import get_bcp47_map
from app.services.ai.schemas import TranslationResult

_BCP47_MAP: dict[str, str] = get_bcp47_map()


def normalize_bcp47(lang: str, *, allow_auto: bool = False) -> str:
    """Map short language codes (en, hi, mr) to Sarvam BCP-47 codes."""
    key = lang.strip().lower()
    mapped = _BCP47_MAP.get(key)
    if mapped is None or (mapped == "auto" and not allow_auto):
        raise SarvamBadRequestError(f"Unsupported language code: '{lang}'.")
    return mapped


class TranslationService:
    """Reusable translation service backed by Sarvam Mayura (`mayura:v1`)."""

    def __init__(
        self,
        client: SarvamClient | None = None,
        control: SarvamControlService | None = None,
    ) -> None:
        self._client = client or SarvamClient()
        self._model = get_settings().sarvam_translation_model
        self._control = control or SarvamControlService()

    async def translate(
        self,
        text: str,
        target_language: str,
        source_language: str = "auto",
        mode: str = "modern-colloquial",
    ) -> TranslationResult:
        """Translate text while returning original and translated text separately."""
        self._control.ensure_operation_enabled("translate")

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

        cached = await self._control.get_cached_translation(
            text=cleaned,
            target_language=tgt,
            source_language=src,
        )
        if cached is not None:
            await self._control.record_usage(
                operation="translate",
                model=self._model,
                duration_ms=0.0,
                status="success",
                cache_hit=True,
                char_count=len(cleaned),
            )
            return TranslationResult(
                original_text=cleaned,
                translated_text=cached,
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
        started = time.perf_counter()
        try:
            data = await self._client.post_json("/translate", payload)
        except Exception:
            await self._control.record_usage(
                operation="translate",
                model=self._model,
                duration_ms=(time.perf_counter() - started) * 1000,
                status="error",
                cache_hit=False,
                retry_count=self._client.last_retry_count,
                char_count=len(cleaned),
            )
            raise

        translated = str(data.get("translated_text") or "").strip()
        if not translated:
            translated = cleaned
        else:
            await self._control.set_cached_translation(
                text=cleaned,
                target_language=tgt,
                source_language=src,
                translated_text=translated,
            )

        await self._control.record_usage(
            operation="translate",
            model=self._model,
            duration_ms=(time.perf_counter() - started) * 1000,
            status="success",
            cache_hit=False,
            retry_count=self._client.last_retry_count,
            char_count=len(cleaned),
        )

        detected_src = str(data.get("source_language_code") or src)
        return TranslationResult(
            original_text=cleaned,
            translated_text=translated,
            source_language=detected_src,
            target_language=tgt,
            model=self._model,
        )

    async def translate_batch(
        self,
        items: dict[str, str],
        target_language: str,
        source_language: str = "en",
        mode: str = "modern-colloquial",
        max_batch_chars: int = 850,
    ) -> tuple[dict[str, str], bool]:
        """Batch-translate a dictionary of UI strings using newline packing and persistent cache."""
        self._control.ensure_operation_enabled("translate")
        src = normalize_bcp47(source_language, allow_auto=False)
        tgt = normalize_bcp47(target_language, allow_auto=False)

        if src == tgt:
            return dict(items), False

        results: dict[str, str] = {}
        uncached: list[tuple[str, str]] = []

        for key, raw_text in items.items():
            cleaned = raw_text.strip()
            if not cleaned:
                results[key] = raw_text
                continue
            cached = await self._control.get_cached_translation(
                text=cleaned,
                target_language=tgt,
                source_language=src,
            )
            if cached is not None:
                results[key] = cached
                await self._control.record_usage(
                    operation="translate",
                    model=self._model,
                    duration_ms=0.0,
                    status="success",
                    cache_hit=True,
                    char_count=len(cleaned),
                )
            else:
                uncached.append((key, cleaned))

        if not uncached:
            return results, False

        # Pack single-line strings into newline-delimited batches <= max_batch_chars
        batches: list[list[tuple[str, str]]] = []
        current_batch: list[tuple[str, str]] = []
        current_len = 0
        multiline_items: list[tuple[str, str]] = []

        for key, txt in uncached:
            if "\n" in txt or len(txt) > max_batch_chars:
                multiline_items.append((key, txt))
                continue
            added_len = len(txt) + (1 if current_batch else 0)
            if current_batch and (current_len + added_len) > max_batch_chars:
                batches.append(current_batch)
                current_batch = [(key, txt)]
                current_len = len(txt)
            else:
                current_batch.append((key, txt))
                current_len += added_len

        if current_batch:
            batches.append(current_batch)

        partial_failure = False

        for batch in batches:
            if len(batch) == 1:
                k, txt = batch[0]
                try:
                    res = await self.translate(
                        text=txt,
                        target_language=target_language,
                        source_language=source_language,
                        mode=mode,
                    )
                    results[k] = res.translated_text
                except SarvamServiceError:
                    results[k] = txt
                    partial_failure = True
                continue

            joined = "\n".join(txt for _, txt in batch)
            started = time.perf_counter()
            try:
                data = await self._client.post_json(
                    "/translate",
                    {
                        "input": joined,
                        "source_language_code": src,
                        "target_language_code": tgt,
                        "model": self._model,
                        "mode": mode,
                    },
                )
                translated_blob = str(data.get("translated_text") or "").strip()
                lines = [ln.strip() for ln in translated_blob.split("\n")] if translated_blob else []
                await self._control.record_usage(
                    operation="translate",
                    model=self._model,
                    duration_ms=(time.perf_counter() - started) * 1000,
                    status="success",
                    cache_hit=False,
                    retry_count=self._client.last_retry_count,
                    char_count=len(joined),
                )
                if len(lines) == len(batch) and all(lines):
                    for (k, orig_txt), trans_txt in zip(batch, lines):
                        results[k] = trans_txt
                        await self._control.set_cached_translation(
                            text=orig_txt,
                            target_language=tgt,
                            source_language=src,
                            translated_text=trans_txt,
                        )
                    continue
            except SarvamServiceError:
                await self._control.record_usage(
                    operation="translate",
                    model=self._model,
                    duration_ms=(time.perf_counter() - started) * 1000,
                    status="error",
                    cache_hit=False,
                    retry_count=self._client.last_retry_count,
                    char_count=len(joined),
                )

            # Fallback to per-item translation only for this mismatched/failed batch
            for k, orig_txt in batch:
                try:
                    res = await self.translate(
                        text=orig_txt,
                        target_language=target_language,
                        source_language=source_language,
                        mode=mode,
                    )
                    results[k] = res.translated_text
                except SarvamServiceError:
                    results[k] = orig_txt
                    partial_failure = True

        for k, orig_txt in multiline_items:
            try:
                res = await self.translate(
                    text=orig_txt,
                    target_language=target_language,
                    source_language=source_language,
                    mode=mode,
                )
                results[k] = res.translated_text
            except SarvamServiceError:
                results[k] = orig_txt
                partial_failure = True

        return results, partial_failure
