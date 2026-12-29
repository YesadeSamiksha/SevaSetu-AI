import hashlib
import logging
import time
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import get_settings
from app.services.ai.exceptions import SarvamDisabledError, SarvamRateLimitError

logger = logging.getLogger("sarvam_usage")

SarvamOperation = Literal["chat", "triage", "translate", "stt", "tts"]

TRANSLATION_CACHE_VERSION = "v1"
TRIAGE_CACHE_VERSION = "v1"
_MAX_MEMORY_TRANSLATIONS = 2000
_MAX_MEMORY_TTS = 100
_MAX_MEMORY_TRIAGE = 500


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


class SarvamControlService:
    """Centralized Sarvam AI request control, rate limiting, caching, and privacy-safe usage logging."""

    def __init__(self, db: AsyncDatabase | None = None) -> None:
        self._db = db
        self._memory_rate_limits: dict[tuple[str, str, int], int] = {}
        self._memory_daily_budgets: dict[tuple[str, str], int] = {}
        self._memory_translations: OrderedDict[tuple[str, str, str, str], str] = OrderedDict()
        self._memory_tts: OrderedDict[tuple[str, str, str, str], bytes] = OrderedDict()
        self._memory_triage: OrderedDict[tuple[str, str], dict[str, Any]] = OrderedDict()
        self._memory_idempotency: dict[tuple[str, str, str], float] = {}

    def ensure_operation_enabled(self, operation: SarvamOperation) -> None:
        """Verify global and per-operation Sarvam feature switches."""
        settings = get_settings()
        if not settings.sarvam_enabled:
            raise SarvamDisabledError("Sarvam AI is disabled by system configuration.")

        enabled_map: dict[SarvamOperation, bool] = {
            "chat": settings.sarvam_chat_enabled,
            "triage": settings.sarvam_triage_enabled,
            "translate": settings.sarvam_translate_enabled,
            "stt": settings.sarvam_stt_enabled,
            "tts": settings.sarvam_tts_enabled,
        }
        if not enabled_map.get(operation, True):
            raise SarvamDisabledError(
                f"Sarvam AI '{operation}' operation is disabled by system configuration."
            )

    def _limit_for_operation(self, operation: SarvamOperation) -> int:
        settings = get_settings()
        return {
            "chat": settings.sarvam_chat_rate_limit,
            "triage": settings.sarvam_triage_rate_limit,
            "translate": settings.sarvam_translate_rate_limit,
            "stt": settings.sarvam_stt_rate_limit,
            "tts": settings.sarvam_tts_rate_limit,
        }[operation]

    def _daily_limit_for_operation(self, operation: SarvamOperation) -> int:
        settings = get_settings()
        return {
            "chat": settings.sarvam_daily_chat_limit,
            "triage": settings.sarvam_daily_triage_limit,
            "translate": settings.sarvam_daily_translate_limit,
            "stt": settings.sarvam_daily_stt_limit,
            "tts": settings.sarvam_daily_tts_limit,
        }[operation]

    async def _increment_daily_counter(
        self,
        *,
        day_str: str,
        scope_key: str,
        units: int,
    ) -> int:
        if self._db is not None:
            doc_id = f"{day_str}:{scope_key}"
            expires_at = datetime.now(timezone.utc) + timedelta(days=2)
            doc = await self._db["sarvam_daily_budgets"].find_one_and_update(
                {"_id": doc_id},
                {
                    "$inc": {"count": units},
                    "$setOnInsert": {
                        "day": day_str,
                        "scope": scope_key,
                        "expires_at": expires_at,
                    },
                },
                upsert=True,
                return_document=ReturnDocument.AFTER,
            )
            return int((doc or {}).get("count", units))

        mem_key = (day_str, scope_key)
        stale = [k for k in self._memory_daily_budgets if k[0] != day_str]
        for k in stale:
            self._memory_daily_budgets.pop(k, None)
        next_val = self._memory_daily_budgets.get(mem_key, 0) + units
        self._memory_daily_budgets[mem_key] = next_val
        return next_val

    async def _decrement_daily_counter(
        self,
        *,
        day_str: str,
        scope_key: str,
        units: int,
    ) -> None:
        if self._db is not None:
            doc_id = f"{day_str}:{scope_key}"
            await self._db["sarvam_daily_budgets"].update_one(
                {"_id": doc_id},
                {"$inc": {"count": -units}},
            )
        else:
            mem_key = (day_str, scope_key)
            if mem_key in self._memory_daily_budgets:
                self._memory_daily_budgets[mem_key] = max(
                    0, self._memory_daily_budgets[mem_key] - units
                )

    def _warn_if_threshold_crossed(
        self, *, scope: str, operation: str, count: int, limit: int
    ) -> None:
        ratio_cfg = max(0.1, min(1.0, get_settings().sarvam_budget_warning_ratio))
        threshold = max(1, int(limit * ratio_cfg))
        if count == threshold:
            logger.warning(
                "sarvam_budget_warning scope=%s operation=%s count=%s limit=%s",
                scope,
                operation,
                count,
                limit,
            )

    async def check_daily_budget(
        self,
        *,
        user_id: str,
        operation: SarvamOperation,
        units: int = 1,
    ) -> None:
        """Enforce persisted daily global, per-user, and per-operation request budgets."""
        settings = get_settings()
        day_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")

        global_limit = max(1, settings.sarvam_daily_global_budget)
        user_limit = max(1, settings.sarvam_daily_user_budget)
        op_limit = max(1, self._daily_limit_for_operation(operation))

        global_count = await self._increment_daily_counter(
            day_str=day_str, scope_key="global", units=units
        )
        if global_count > global_limit:
            await self._decrement_daily_counter(
                day_str=day_str, scope_key="global", units=units
            )
            await self.record_usage(
                operation=operation,
                model="budget_guard",
                duration_ms=0,
                status="rate_limited",
                cache_hit=False,
            )
            raise SarvamRateLimitError(
                "Daily global AI request budget reached. Please try again tomorrow."
            )
        self._warn_if_threshold_crossed(
            scope="global", operation=operation, count=global_count, limit=global_limit
        )

        op_count = await self._increment_daily_counter(
            day_str=day_str, scope_key=f"op:{operation}", units=units
        )
        if op_count > op_limit:
            await self._decrement_daily_counter(
                day_str=day_str, scope_key="global", units=units
            )
            await self._decrement_daily_counter(
                day_str=day_str, scope_key=f"op:{operation}", units=units
            )
            await self.record_usage(
                operation=operation,
                model="budget_guard",
                duration_ms=0,
                status="rate_limited",
                cache_hit=False,
            )
            raise SarvamRateLimitError(
                f"Daily {operation} AI request budget reached. Please try again later."
            )
        self._warn_if_threshold_crossed(
            scope="operation", operation=operation, count=op_count, limit=op_limit
        )

        user_count = await self._increment_daily_counter(
            day_str=day_str, scope_key=f"user:{user_id}", units=units
        )
        if user_count > user_limit:
            await self._decrement_daily_counter(
                day_str=day_str, scope_key="global", units=units
            )
            await self._decrement_daily_counter(
                day_str=day_str, scope_key=f"op:{operation}", units=units
            )
            await self._decrement_daily_counter(
                day_str=day_str, scope_key=f"user:{user_id}", units=units
            )
            await self.record_usage(
                operation=operation,
                model="budget_guard",
                duration_ms=0,
                status="rate_limited",
                cache_hit=False,
            )
            raise SarvamRateLimitError(
                "Daily per-user AI request limit reached. Please try again tomorrow."
            )
        self._warn_if_threshold_crossed(
            scope="user", operation=operation, count=user_count, limit=user_limit
        )

    async def check_rate_limit(
        self,
        *,
        user_id: str,
        operation: SarvamOperation,
        units: int = 1,
        limit_override: int | None = None,
    ) -> None:
        """Enforce per-user and per-operation rate limits (MongoDB-backed when DB is present)."""
        settings = get_settings()
        limit = max(
            1,
            limit_override
            if limit_override is not None
            else self._limit_for_operation(operation),
        )
        window_seconds = max(1, settings.sarvam_rate_limit_window_seconds)
        now_ts = int(time.time())
        bucket = now_ts // window_seconds

        if self._db is not None:
            key = f"{user_id}:{operation}:{bucket}"
            expires_at = datetime.fromtimestamp(
                (bucket + 2) * window_seconds, tz=timezone.utc
            )
            doc = await self._db["sarvam_rate_limits"].find_one_and_update(
                {"_id": key},
                {
                    "$inc": {"count": units},
                    "$setOnInsert": {
                        "user_id": user_id,
                        "operation": operation,
                        "expires_at": expires_at,
                    },
                },
                upsert=True,
                return_document=ReturnDocument.AFTER,
            )
            current_count = int((doc or {}).get("count", units))
        else:
            mem_key = (user_id, operation, bucket)
            # Prune expired buckets
            stale = [k for k in self._memory_rate_limits if k[2] < bucket - 1]
            for k in stale:
                self._memory_rate_limits.pop(k, None)
            current_count = self._memory_rate_limits.get(mem_key, 0) + units
            self._memory_rate_limits[mem_key] = current_count

        if current_count > limit:
            await self.record_usage(
                operation=operation,
                model="rate_limiter",
                duration_ms=0,
                status="rate_limited",
                cache_hit=False,
            )
            raise SarvamRateLimitError(
                f"Rate limit exceeded for {operation}. Please wait before trying again."
            )

        await self.check_daily_budget(
            user_id=user_id,
            operation=operation,
            units=units,
        )

    async def get_cached_translation(
        self,
        *,
        text: str,
        target_language: str,
        source_language: str,
    ) -> str | None:
        """Retrieve cached translation from memory L1 or MongoDB L2 cache."""
        text_hash = _sha256(text)
        mem_key = (TRANSLATION_CACHE_VERSION, target_language, source_language, text_hash)
        if mem_key in self._memory_translations:
            self._memory_translations.move_to_end(mem_key)
            return self._memory_translations[mem_key]

        if self._db is not None:
            doc_id = f"{TRANSLATION_CACHE_VERSION}:{target_language}:{source_language}:{text_hash}"
            doc = await self._db["sarvam_translation_cache"].find_one({"_id": doc_id})
            if doc and isinstance(doc.get("translated_text"), str):
                val = doc["translated_text"]
                self._store_memory_translation(mem_key, val)
                return val
        return None

    async def set_cached_translation(
        self,
        *,
        text: str,
        target_language: str,
        source_language: str,
        translated_text: str,
    ) -> None:
        """Persist translation in memory L1 and MongoDB L2 cache."""
        text_hash = _sha256(text)
        mem_key = (TRANSLATION_CACHE_VERSION, target_language, source_language, text_hash)
        self._store_memory_translation(mem_key, translated_text)

        if self._db is not None:
            doc_id = f"{TRANSLATION_CACHE_VERSION}:{target_language}:{source_language}:{text_hash}"
            await self._db["sarvam_translation_cache"].update_one(
                {"_id": doc_id},
                {
                    "$set": {
                        "version": TRANSLATION_CACHE_VERSION,
                        "target_language": target_language,
                        "source_language": source_language,
                        "text_hash": text_hash,
                        "translated_text": translated_text,
                        "updated_at": datetime.now(timezone.utc),
                    }
                },
                upsert=True,
            )

    def _store_memory_translation(
        self, key: tuple[str, str, str, str], value: str
    ) -> None:
        self._memory_translations[key] = value
        self._memory_translations.move_to_end(key)
        while len(self._memory_translations) > _MAX_MEMORY_TRANSLATIONS:
            self._memory_translations.popitem(last=False)

    async def get_cached_tts(
        self,
        *,
        user_id: str,
        text: str,
        language_code: str,
        speaker: str,
    ) -> bytes | None:
        """Retrieve cached TTS audio scoped strictly to the requesting user."""
        text_hash = _sha256(text)
        mem_key = (user_id, text_hash, language_code, speaker)
        if mem_key in self._memory_tts:
            self._memory_tts.move_to_end(mem_key)
            return self._memory_tts[mem_key]

        if self._db is not None:
            doc_id = f"{user_id}:{text_hash}:{language_code}:{speaker}"
            doc = await self._db["sarvam_tts_cache"].find_one({"_id": doc_id})
            if doc and isinstance(doc.get("audio_bytes"), (bytes, bytearray)):
                audio = bytes(doc["audio_bytes"])
                self._store_memory_tts(mem_key, audio)
                return audio
        return None

    async def set_cached_tts(
        self,
        *,
        user_id: str,
        text: str,
        language_code: str,
        speaker: str,
        audio_bytes: bytes,
    ) -> None:
        """Cache TTS audio scoped strictly to the requesting user."""
        text_hash = _sha256(text)
        mem_key = (user_id, text_hash, language_code, speaker)
        self._store_memory_tts(mem_key, audio_bytes)

        if self._db is not None and len(audio_bytes) <= 2 * 1024 * 1024:
            doc_id = f"{user_id}:{text_hash}:{language_code}:{speaker}"
            await self._db["sarvam_tts_cache"].update_one(
                {"_id": doc_id},
                {
                    "$set": {
                        "user_id": user_id,
                        "text_hash": text_hash,
                        "language_code": language_code,
                        "speaker": speaker,
                        "audio_bytes": audio_bytes,
                        "updated_at": datetime.now(timezone.utc),
                    }
                },
                upsert=True,
            )

    def _store_memory_tts(
        self, key: tuple[str, str, str, str], value: bytes
    ) -> None:
        self._memory_tts[key] = value
        self._memory_tts.move_to_end(key)
        while len(self._memory_tts) > _MAX_MEMORY_TTS:
            self._memory_tts.popitem(last=False)

    async def get_cached_triage(
        self,
        *,
        model: str,
        signature_text: str,
    ) -> dict[str, Any] | None:
        """Retrieve cached triage classification for identical input and model/config."""
        sig_hash = _sha256(signature_text)
        mem_key = (f"{TRIAGE_CACHE_VERSION}:{model}", sig_hash)
        if mem_key in self._memory_triage:
            self._memory_triage.move_to_end(mem_key)
            return dict(self._memory_triage[mem_key])

        if self._db is not None:
            doc_id = f"{TRIAGE_CACHE_VERSION}:{model}:{sig_hash}"
            doc = await self._db["sarvam_triage_cache"].find_one({"_id": doc_id})
            if doc and isinstance(doc.get("classification"), dict):
                val = dict(doc["classification"])
                self._store_memory_triage(mem_key, val)
                return val
        return None

    async def set_cached_triage(
        self,
        *,
        model: str,
        signature_text: str,
        classification: dict[str, Any],
    ) -> None:
        """Store validated triage classification in memory and MongoDB cache."""
        sig_hash = _sha256(signature_text)
        mem_key = (f"{TRIAGE_CACHE_VERSION}:{model}", sig_hash)
        self._store_memory_triage(mem_key, dict(classification))

        if self._db is not None:
            doc_id = f"{TRIAGE_CACHE_VERSION}:{model}:{sig_hash}"
            await self._db["sarvam_triage_cache"].update_one(
                {"_id": doc_id},
                {
                    "$set": {
                        "version": TRIAGE_CACHE_VERSION,
                        "model": model,
                        "classification": dict(classification),
                        "updated_at": datetime.now(timezone.utc),
                    }
                },
                upsert=True,
            )

    def _store_memory_triage(
        self, key: tuple[str, str], value: dict[str, Any]
    ) -> None:
        self._memory_triage[key] = value
        self._memory_triage.move_to_end(key)
        while len(self._memory_triage) > _MAX_MEMORY_TRIAGE:
            self._memory_triage.popitem(last=False)

    async def check_and_record_idempotency(
        self,
        *,
        user_id: str,
        scope: str,
        key_material: str,
        ttl_seconds: int = 30,
    ) -> str | None:
        """Return existing resource_id if this identical request was already processed recently."""
        key_hash = _sha256(key_material)
        now = time.time()

        if self._db is not None:
            doc_id = f"{user_id}:{scope}:{key_hash}"
            doc = await self._db["sarvam_idempotency"].find_one({"_id": doc_id})
            if doc:
                expires_at = doc.get("expires_at")
                if isinstance(expires_at, datetime) and expires_at.replace(
                    tzinfo=expires_at.tzinfo or timezone.utc
                ) > datetime.now(timezone.utc):
                    return str(doc.get("resource_id") or "")
            return None

        mem_key = (user_id, scope, key_hash)
        exp = self._memory_idempotency.get(mem_key)
        if exp and exp > now:
            return "cached"
        return None

    async def save_idempotency(
        self,
        *,
        user_id: str,
        scope: str,
        key_material: str,
        resource_id: str,
        ttl_seconds: int = 30,
    ) -> None:
        """Record an idempotency marker for a completed submission."""
        key_hash = _sha256(key_material)
        if self._db is not None:
            doc_id = f"{user_id}:{scope}:{key_hash}"
            expires_at = datetime.now(timezone.utc) + timedelta(seconds=ttl_seconds)
            await self._db["sarvam_idempotency"].update_one(
                {"_id": doc_id},
                {
                    "$set": {
                        "user_id": user_id,
                        "scope": scope,
                        "resource_id": resource_id,
                        "expires_at": expires_at,
                    }
                },
                upsert=True,
            )
        else:
            mem_key = (user_id, scope, key_hash)
            self._memory_idempotency[mem_key] = time.time() + ttl_seconds

    async def record_usage(
        self,
        *,
        operation: SarvamOperation,
        model: str,
        duration_ms: float,
        status: Literal["success", "error", "disabled", "rate_limited"],
        cache_hit: bool,
        retry_count: int = 0,
        input_tokens: int | None = None,
        output_tokens: int | None = None,
        char_count: int | None = None,
        audio_seconds: float | None = None,
    ) -> None:
        """Emit privacy-safe structured usage logs without prompts, messages, audio, or keys."""
        now = datetime.now(timezone.utc)
        logger.info(
            "sarvam_usage operation=%s model=%s status=%s cache_hit=%s duration_ms=%.1f "
            "retry_count=%s input_tokens=%s output_tokens=%s char_count=%s audio_seconds=%s",
            operation,
            model,
            status,
            cache_hit,
            duration_ms,
            retry_count,
            input_tokens,
            output_tokens,
            char_count,
            audio_seconds,
        )
        if self._db is not None:
            doc: dict[str, Any] = {
                "operation": operation,
                "model": model,
                "timestamp": now,
                "duration_ms": round(duration_ms, 2),
                "input_tokens": input_tokens,
                "output_tokens": output_tokens,
                "char_count": char_count,
                "audio_seconds": audio_seconds,
                "status": status,
                "retry_count": retry_count,
                "cache_hit": cache_hit,
            }
            try:
                await self._db["sarvam_usage_logs"].insert_one(doc)
            except Exception:
                logger.warning("sarvam_usage_persist_failed operation=%s", operation)

    async def get_usage_summary(self, hours: int = 24) -> dict[str, Any]:
        """Aggregate privacy-safe Sarvam usage statistics over the recent window."""
        if self._db is None:
            return {"window_hours": hours, "operations": {}, "total_requests": 0}

        since = datetime.now(timezone.utc) - timedelta(hours=hours)
        pipeline = [
            {"$match": {"timestamp": {"$gte": since}}},
            {
                "$group": {
                    "_id": "$operation",
                    "requests": {"$sum": 1},
                    "cache_hits": {
                        "$sum": {"$cond": [{"$eq": ["$cache_hit", True]}, 1, 0]}
                    },
                    "errors": {
                        "$sum": {"$cond": [{"$ne": ["$status", "success"]}, 1, 0]}
                    },
                    "input_tokens": {"$sum": {"$ifNull": ["$input_tokens", 0]}},
                    "output_tokens": {"$sum": {"$ifNull": ["$output_tokens", 0]}},
                    "char_count": {"$sum": {"$ifNull": ["$char_count", 0]}},
                    "audio_seconds": {"$sum": {"$ifNull": ["$audio_seconds", 0]}},
                }
            },
        ]
        cursor = await self._db["sarvam_usage_logs"].aggregate(pipeline)
        rows = await cursor.to_list(length=50)
        operations: dict[str, Any] = {}
        total_requests = 0
        for row in rows:
            op = str(row["_id"])
            req_count = int(row.get("requests", 0))
            total_requests += req_count
            operations[op] = {
                "requests": req_count,
                "cache_hits": int(row.get("cache_hits", 0)),
                "errors": int(row.get("errors", 0)),
                "input_tokens": int(row.get("input_tokens", 0)),
                "output_tokens": int(row.get("output_tokens", 0)),
                "char_count": int(row.get("char_count", 0)),
                "audio_seconds": round(float(row.get("audio_seconds", 0.0)), 2),
            }
        return {
            "window_hours": hours,
            "total_requests": total_requests,
            "operations": operations,
        }
