import logging
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.db.indexes import ensure_indexes

logger = logging.getLogger(__name__)


class MongoDBManager:
    """Manages the asynchronous PyMongo client and database lifecycle."""

    def __init__(self) -> None:
        self.client: AsyncMongoClient | None = None
        self.database: AsyncDatabase | None = None

    async def connect(self, uri: str, db_name: str) -> None:
        """Initialize AsyncMongoClient and verify connectivity via ping."""
        cleaned_uri = uri.strip()
        if not cleaned_uri:
            logger.warning(
                "MONGODB_URI is not configured. Database connection skipped."
            )
            self.client = None
            self.database = None
            return

        try:
            client: AsyncMongoClient = AsyncMongoClient(
                cleaned_uri,
                serverSelectionTimeoutMS=5000,
                tz_aware=True,
            )
            await client.admin.command("ping")
            self.client = client
            self.database = client[db_name]
            logger.info("Connected to MongoDB database '%s'.", db_name)
            try:
                await ensure_indexes(self.database)
            except (PyMongoError, Exception) as idx_exc:
                logger.warning(
                    "Index initialization warning (%s).",
                    type(idx_exc).__name__,
                )
        except (PyMongoError, Exception) as exc:
            # Never log the URI or credentials.
            logger.error(
                "MongoDB connection failed during startup (%s).",
                type(exc).__name__,
            )
            self.client = None
            self.database = None

    async def close(self) -> None:
        """Close the MongoDB client cleanly during application shutdown."""
        if self.client is not None:
            await self.client.close()
            self.client = None
            self.database = None
            logger.info("MongoDB connection closed.")

    async def ping(self) -> tuple[bool, str]:
        """Verify live database connectivity without exposing credentials."""
        if self.client is None:
            return (
                False,
                "Database is not connected. Verify MONGODB_URI in apps/api/.env.",
            )

        try:
            await self.client.admin.command("ping")
            return True, "MongoDB connection is healthy."
        except (PyMongoError, Exception) as exc:
            logger.error("MongoDB ping failed (%s).", type(exc).__name__)
            return False, f"MongoDB ping failed ({type(exc).__name__})."


    def get_database(self) -> AsyncDatabase:
        """Return the active AsyncDatabase or raise if not connected."""
        if self.database is None:
            raise RuntimeError("Database is not initialized.")
        return self.database


db_manager = MongoDBManager()
