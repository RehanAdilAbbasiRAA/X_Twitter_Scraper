"""MongoDB cache. Check here first, scrape only on miss.

Every list fetch (posts of a user, replies of a post, ...) stores its docs plus one
`fetch_state` row {limit, count, complete, fetched_ts}. Same or smaller limit later = 0 calls.

Posts never expire. Instead `fetched_ts` tells the analysis service when to run a cheap
"any NEW posts?" top-up (see `prepend_posts`). Replies / retweeters / profiles / pair searches
use their own TTL from config.json "cache" (0 = never expires).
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
    def __init__(self, mongo: Mongo, cache_cfg: dict):
        self.mongo = mongo
        self.posts_check = int(cache_cfg.get("ttl_seconds", 900))
        self.ttl = {
            "profile": int(cache_cfg.get("profile_ttl_seconds", 86400)),
            "replies": int(cache_cfg.get("replies_ttl_seconds", 604800)),
            "query": int(cache_cfg.get("query_ttl_seconds", 21600)),
        }

    @property
    def enabled(self) -> bool:
        return self.mongo.enabled

    @staticmethod
    def _fresh(doc: dict, ttl: int) -> bool:
        return ttl <= 0 or (time.time() - doc.get("fetched_ts", 0)) < ttl

    # ---------- generic list read/write ----------
    async def _read(self, state_id: str, coll, filt: dict, limit: int, partial: bool,
                    ttl: int = 0) -> Optional[list[dict]]:
        """None = miss. partial=True accepts any stored size (cache_only mode)."""
        if not self.enabled:
            return None
        try:
            st = await self.mongo.fetch_state.find_one({"_id": state_id})
            if not st or (not partial and not self._fresh(st, ttl)):
                return None
            if not (partial or st["count"] >= limit or st.get("complete")):
                return None
            cursor = coll.find(filt).sort("seq", 1).limit(0 if partial else limit)
            return [_clean(d) async for d in cursor]
        except Exception as exc:  # noqa: BLE001
            log.warning("cache read failed (%s): %s", state_id, exc)
            return None

    async def _write(self, state_id: str, kind: str, owner: str, coll, filt: dict, limit: int,
                     docs: list[dict], make_id: Callable[[dict], str], extra: dict,
                     complete: Optional[bool] = None) -> None:
        if not self.enabled:
            return
        try:
            fresh_ids = {make_id(d) for d in docs}
            old = []
            async for d in coll.find(filt).sort("seq", 1):  # keep older rows X no longer returns
                if d["_id"] not in fresh_ids:
                    old.append(_clean(d))
            rows, seen = [], set()
            for d in list(docs) + old:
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
                 "complete": (len(docs) < limit) if complete is None else complete,
                 "fetched_ts": time.time()},
                upsert=True,
            )
        except Exception as exc:  # noqa: BLE001
            log.warning("cache write failed (%s): %s", state_id, exc)

    async def touch(self, state_id: str) -> None:
        """Mark a fetch_state as just-checked (no data change)."""
        if not self.enabled:
            return
        try:
            await self.mongo.fetch_state.update_one({"_id": state_id}, {"$set": {"fetched_ts": time.time()}})
        except Exception as exc:  # noqa: BLE001
            log.warning("touch failed (%s): %s", state_id, exc)

    # ---------- profiles ----------
    async def get_profile(self, username: str, stale: bool = False) -> Optional[dict]:
        if not self.enabled:
            return None
        try:
            doc = await self.mongo.profiles.find_one({"_id": username})
        except Exception as exc:  # noqa: BLE001
            log.warning("profile read failed: %s", exc)
            return None
        if not doc or (not stale and not self._fresh(doc, self.ttl["profile"])):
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
    async def posts_state(self, owner: str) -> Optional[dict]:
        if not self.enabled:
            return None
        try:
            return await self.mongo.fetch_state.find_one({"_id": f"posts:{owner}"})
        except Exception as exc:  # noqa: BLE001
            log.warning("posts state read failed: %s", exc)
            return None

    @staticmethod
    def posts_cover(state: Optional[dict], limit: int) -> bool:
        """Cached timeline already holds `limit` posts (or the whole timeline)."""
        return bool(state) and (state["count"] >= limit or bool(state.get("complete")))

    def posts_checked_recently(self, state: dict) -> bool:
        return self.posts_check <= 0 or (time.time() - state.get("fetched_ts", 0)) < self.posts_check

    async def get_posts(self, owner: str, limit: int, partial: bool = False):
        return await self._read(f"posts:{owner}", self.mongo.posts, {"owner": owner}, limit, partial)

    async def post_ids(self, owner: str) -> set[str]:
        try:
            return {d["id"] async for d in self.mongo.posts.find({"owner": owner}, {"id": 1})}
        except Exception as exc:  # noqa: BLE001
            log.warning("post ids read failed: %s", exc)
            return set()

    async def save_posts(self, owner: str, limit: int, posts: list[dict]) -> None:
        await self._write(f"posts:{owner}", "posts", owner, self.mongo.posts, {"owner": owner}, limit,
                          posts, lambda d: f"{owner}:{d['id']}", {"owner": owner})

    async def prepend_posts(self, owner: str, new_posts: list[dict], state: dict) -> None:
        """Add NEWER posts in front of the cached timeline (keeps old rows, no re-scrape)."""
        old = await self.get_posts(owner, 0, partial=True) or []
        merged = new_posts + old
        await self._write(f"posts:{owner}", "posts", owner, self.mongo.posts, {"owner": owner},
                          max(int(state.get("limit", 0)), len(merged)), merged,
                          lambda d: f"{owner}:{d['id']}", {"owner": owner},
                          complete=bool(state.get("complete")))

    # ---------- replies under one post ----------
    async def get_replies(self, post_id: str, limit: int, partial: bool = False):
        return await self._read(f"replies:{post_id}", self.mongo.replies, {"post_id": post_id}, limit, partial,
                                self.ttl["replies"])

    async def save_replies(self, owner: str, post_id: str, limit: int, replies: list[dict]) -> None:
        await self._write(f"replies:{post_id}", "replies", owner, self.mongo.replies, {"post_id": post_id}, limit,
                          replies, lambda d: f"{post_id}:{d['id']}", {"owner": owner, "post_id": post_id})

    # ---------- retweeters of one post ----------
    async def get_retweeters(self, post_id: str, limit: int, partial: bool = False):
        return await self._read(f"retweeters:{post_id}", self.mongo.retweeters, {"post_id": post_id}, limit, partial,
                                self.ttl["replies"])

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
        if not doc or (not partial and not self._fresh(doc, self.ttl["query"])):
            return None
        tweets = doc["tweets"]
        if partial or len(tweets) >= limit or doc.get("complete"):
            return tweets if partial else tweets[:limit]
        return None

    async def save_query(self, query: str, limit: int, tweets: list[dict]) -> None:
        if not self.enabled:
            return
        try:
            prev = await self.mongo.queries.find_one({"_id": query})
            ids = {t["id"] for t in tweets}
            merged = list(tweets) + [t for t in (prev or {}).get("tweets", []) if t["id"] not in ids]
            doc = {"_id": query, "limit": limit, "complete": len(tweets) < limit, "tweets": merged,
                   "fetched_ts": time.time()}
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
