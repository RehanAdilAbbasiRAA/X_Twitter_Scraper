"""MongoDB cache. Check here first, scrape only on miss.

Every list fetch (posts of a user, replies of a post, ...) stores its docs plus one
`fetch_state` row {limit, count, complete}. Same or smaller limit later = 0 calls.
Bigger limit = refetch (twscrape cannot resume from a cursor) and replace.
"""
import logging
import re
import time
from typing import Callable, Optional

from pymongo import ReplaceOne

from app.db import Mongo

log = logging.getLogger(__name__)

_DROP = ("_id", "seq")


def _clean(doc: dict) -> dict:
    return {k: v for k, v in doc.items() if k not in _DROP}


class CacheService:
    def __init__(self, mongo: Mongo, ttl_seconds: int):
        self.mongo = mongo
        self.ttl = ttl_seconds

    @property
    def enabled(self) -> bool:
        return self.mongo.enabled

    def _fresh(self, doc: dict) -> bool:
        return self.ttl <= 0 or (time.time() - doc.get("fetched_ts", 0)) < self.ttl

    # ---------- generic list read/write ----------
    async def _read(self, state_id: str, coll, filt: dict, limit: int, partial: bool) -> Optional[list[dict]]:
        """None = miss. partial=True accepts any stored size (cache_only mode)."""
        if not self.enabled:
            return None
        try:
            st = await self.mongo.fetch_state.find_one({"_id": state_id})
            if not st or not self._fresh(st):
                return None
            if not (partial or st["count"] >= limit or st.get("complete")):
                return None
            cursor = coll.find(filt).sort("seq", 1).limit(limit if not partial else 0)
            return [_clean(d) async for d in cursor]
        except Exception as exc:  # noqa: BLE001
            log.warning("cache read failed (%s): %s", state_id, exc)
            return None

    async def _write(self, state_id: str, kind: str, owner: str, coll, filt: dict, limit: int,
                     docs: list[dict], make_id: Callable[[dict], str], extra: dict) -> None:
        if not self.enabled:
            return
        try:
            rows, seen = [], set()
            for i, d in enumerate(docs):
                _id = make_id(d)
                if _id in seen:
                    continue
                seen.add(_id)
                rows.append({**d, **extra, "_id": _id, "seq": len(rows)})
            await coll.delete_many(filt)
            if rows:
                await coll.insert_many(rows, ordered=False)
            await self.mongo.fetch_state.replace_one(
                {"_id": state_id},
                {"_id": state_id, "kind": kind, "owner": owner, "limit": limit, "count": len(rows),
                 "complete": len(rows) < limit, "fetched_ts": time.time()},
                upsert=True,
            )
        except Exception as exc:  # noqa: BLE001
            log.warning("cache write failed (%s): %s", state_id, exc)

    # ---------- profiles ----------
    async def get_profile(self, username: str) -> Optional[dict]:
        if not self.enabled:
            return None
        try:
            doc = await self.mongo.profiles.find_one({"_id": username})
        except Exception as exc:  # noqa: BLE001
            log.warning("profile read failed: %s", exc)
            return None
        if not doc or not self._fresh(doc):
            return None
        return {k: v for k, v in doc.items() if k not in ("_id", "fetched_ts")}

    async def save_profile(self, profile: dict) -> None:
        if not self.enabled:
            return
        try:
            await self.mongo.profiles.replace_one(
                {"_id": profile["username"]}, {**profile, "_id": profile["username"], "fetched_ts": time.time()},
                upsert=True,
            )
        except Exception as exc:  # noqa: BLE001
            log.warning("profile write failed: %s", exc)

    # ---------- posts (one user's timeline) ----------
    async def get_posts(self, owner: str, limit: int, partial: bool = False):
        return await self._read(f"posts:{owner}", self.mongo.posts, {"owner": owner}, limit, partial)

    async def save_posts(self, owner: str, limit: int, posts: list[dict]) -> None:
        await self._write(f"posts:{owner}", "posts", owner, self.mongo.posts, {"owner": owner}, limit,
                          posts, lambda d: f"{owner}:{d['id']}", {"owner": owner})

    # ---------- replies under one post ----------
    async def get_replies(self, post_id: str, limit: int, partial: bool = False):
        return await self._read(f"replies:{post_id}", self.mongo.replies, {"post_id": post_id}, limit, partial)

    async def save_replies(self, owner: str, post_id: str, limit: int, replies: list[dict]) -> None:
        await self._write(f"replies:{post_id}", "replies", owner, self.mongo.replies, {"post_id": post_id}, limit,
                          replies, lambda d: f"{post_id}:{d['id']}", {"owner": owner, "post_id": post_id})

    # ---------- retweeters of one post ----------
    async def get_retweeters(self, post_id: str, limit: int, partial: bool = False):
        return await self._read(f"retweeters:{post_id}", self.mongo.retweeters, {"post_id": post_id}, limit, partial)

    async def save_retweeters(self, owner: str, post_id: str, limit: int, users: list[dict]) -> None:
        await self._write(f"retweeters:{post_id}", "retweeters", owner, self.mongo.retweeters,
                          {"post_id": post_id}, limit, users, lambda d: f"{post_id}:{d['username']}",
                          {"owner": owner, "post_id": post_id})

    # ---------- pair searches (`from:a @b`) ----------
    async def get_query(self, query: str, limit: int, partial: bool = False) -> Optional[list[dict]]:
        if not self.enabled:
            return None
        try:
            doc = await self.mongo.queries.find_one({"_id": query})
        except Exception as exc:  # noqa: BLE001
            log.warning("query cache read failed: %s", exc)
            return None
        if not doc or not self._fresh(doc):
            return None
        tweets = doc["tweets"]
        if partial or len(tweets) >= limit or doc.get("complete"):
            return tweets[:limit] if not partial else tweets
        return None

    async def save_query(self, query: str, limit: int, tweets: list[dict]) -> None:
        if not self.enabled:
            return
        doc = {"_id": query, "limit": limit, "complete": len(tweets) < limit, "tweets": tweets,
               "fetched_ts": time.time()}
        try:
            await self.mongo.queries.replace_one({"_id": query}, doc, upsert=True)
        except Exception as exc:  # noqa: BLE001
            log.warning("query cache write failed: %s", exc)

    # ---------- sentiment ----------
    async def get_sentiments(self, keys: list[str]) -> dict[str, str]:
        if not self.enabled or not keys:
            return {}
        try:
            cursor = self.mongo.sentiments.find({"_id": {"$in": keys}})
            return {d["_id"]: d["sentiment"] async for d in cursor}
        except Exception as exc:  # noqa: BLE001
            log.warning("sentiment cache read failed: %s", exc)
            return {}

    async def save_sentiments(self, mapping: dict[str, str]) -> None:
        if not self.enabled or not mapping:
            return
        ops = [ReplaceOne({"_id": k}, {"_id": k, "sentiment": v}, upsert=True) for k, v in mapping.items()]
        try:
            await self.mongo.sentiments.bulk_write(ops, ordered=False)
        except Exception as exc:  # noqa: BLE001
            log.warning("sentiment cache write failed: %s", exc)

    # ---------- admin ----------
    async def list(self) -> dict:
        if not self.enabled:
            return {"enabled": False, "users": [], "queries": 0, "sentiments": 0}
        users = []
        async for p in self.mongo.profiles.find({}):
            u = p["_id"]
            users.append({
                "username": u,
                "name": p.get("name"),
                "posts": await self.mongo.posts.count_documents({"owner": u}),
                "replies": await self.mongo.replies.count_documents({"owner": u}),
                "retweeters": await self.mongo.retweeters.count_documents({"owner": u}),
                "fetched_ts": p.get("fetched_ts"),
            })
        return {
            "enabled": True,
            "users": users,
            "queries": await self.mongo.queries.count_documents({}),
            "sentiments": await self.mongo.sentiments.count_documents({}),
        }

    async def delete_user(self, username: str) -> dict:
        if not self.enabled:
            return {}
        m = self.mongo
        rx = {"$regex": re.escape(username), "$options": "i"}
        return {
            "profile": (await m.profiles.delete_many({"_id": username})).deleted_count,
            "posts": (await m.posts.delete_many({"owner": username})).deleted_count,
            "replies": (await m.replies.delete_many({"owner": username})).deleted_count,
            "retweeters": (await m.retweeters.delete_many({"owner": username})).deleted_count,
            "fetch_state": (await m.fetch_state.delete_many({"owner": username})).deleted_count,
            "queries": (await m.queries.delete_many({"_id": rx})).deleted_count,
        }

    async def clear(self) -> dict:
        if not self.enabled:
            return {}
        out = {}
        for name in ("profiles", "posts", "replies", "retweeters", "queries", "sentiments", "fetch_state"):
            out[name] = (await getattr(self.mongo, name).delete_many({})).deleted_count
        return out
