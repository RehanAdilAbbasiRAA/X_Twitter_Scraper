"""All MongoDB wiring. Collections + indexes are created on startup.

Database (mongo.db, default x_interaction_graph):
  profiles     _id=username        bio, followers, following, location, joined, avatar
  posts        _id=owner:id        one user's timeline posts, `seq` keeps API order
  replies      _id=post:id         replies found under one of the owner's posts
  retweeters   _id=post:username   users who retweeted one of the owner's posts
  queries      _id=search string   `from:a @b` search hits (interaction between two targets)
  sentiments   _id=tweet:from>to:model   stance label per tweet (never re-asked)
  fetch_state  _id=kind:key        per-fetch limit/count/complete -> same request = 0 calls
  usage        _id=YYYY-MM-DD      X requests made per UTC day
If MongoDB is unreachable the API still works, just without cache.
"""
import inspect
import logging
import re
from datetime import datetime, timezone
from typing import Any

from app.utils.helpers import now_iso

log = logging.getLogger(__name__)

COLLECTIONS: dict[str, list[list[tuple[str, int]]]] = {
    "profiles": [],
    "posts": [[("owner", 1), ("seq", 1)]],
    "replies": [[("owner", 1), ("post_id", 1)], [("post_id", 1), ("seq", 1)]],
    "retweeters": [[("post_id", 1), ("seq", 1)], [("owner", 1)]],
    "queries": [],
    "sentiments": [],
    "fetch_state": [[("owner", 1)]],
    "usage": [],
}


def safe_uri(uri: str) -> str:
    return re.sub(r"//[^@/]+@", "//***@", uri)


class Mongo:
    def __init__(self, uri: str, db_name: str, client: Any = None):
        if client is None:
            if uri.startswith("mongomock://"):  # tests only
                from mongomock_motor import AsyncMongoMockClient

                client = AsyncMongoMockClient()
                self._injected = True
            else:
                from pymongo import AsyncMongoClient

                client = AsyncMongoClient(uri, serverSelectionTimeoutMS=3000)
                self._injected = False
        else:
            self._injected = True
        self.uri, self.db_name, self.client = uri, db_name, client
        self.db = client[db_name]
        for name in COLLECTIONS:
            setattr(self, name, self.db[name])
        self.enabled = False

    async def init(self) -> None:
        try:
            if not self._injected:
                await self.client.admin.command("ping")
            existing = set(await self.db.list_collection_names())
            for name, indexes in COLLECTIONS.items():
                if name not in existing:
                    await self.db.create_collection(name)
                    log.info("created collection %s.%s", self.db_name, name)
                for keys in indexes:
                    await self.db[name].create_index(keys)
            self.enabled = True
        except Exception as exc:  # noqa: BLE001
            log.warning("MongoDB unreachable at %s (%s). Running WITHOUT cache.", safe_uri(self.uri), exc)

    async def close(self) -> None:
        r = self.client.close()
        if inspect.isawaitable(r):
            await r


class Usage:
    """Per-day count of X requests (twscrape is free, but accounts get rate-limited)."""

    def __init__(self, mongo: Mongo):
        self.mongo = mongo

    @staticmethod
    def day() -> str:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")

    async def add(self, requests: int = 1) -> None:
        if not self.mongo.enabled:
            return
        try:
            await self.mongo.usage.update_one(
                {"_id": self.day()},
                {"$inc": {"requests": requests}, "$set": {"updated_at": now_iso()}},
                upsert=True,
            )
        except Exception as exc:  # noqa: BLE001
            log.warning("usage write failed: %s", exc)

    async def today(self) -> dict:
        doc: dict = {}
        if self.mongo.enabled:
            try:
                doc = await self.mongo.usage.find_one({"_id": self.day()}) or {}
            except Exception:  # noqa: BLE001
                doc = {}
        return {"day": self.day(), "requests": doc.get("requests", 0), "mongo": self.mongo.enabled}
