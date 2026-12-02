"""twscrape wrapper: account pool (accounts.json) + rate-limited calls.

Every call: one semaphore (serial), random delay, retries on rate limit, usage counted.
Returns (data, ok). ok=False = failure -> caller must NOT cache it.
"""
import asyncio
import json
import logging
import random
import shutil
import tempfile
from typing import Awaitable, Callable

from fastapi import HTTPException
from twscrape import API, gather

from app.config import Settings
from app.db import Usage
from app.utils.helpers import tweet_to_dict, user_to_dict

log = logging.getLogger(__name__)


class ScraperService:
    def __init__(self, settings: Settings, usage: Usage):
        self.s = settings
        self.cfg = settings.scrape
        self.usage = usage
        self.api: API | None = None
        self.semaphore = asyncio.Semaphore(1)  # serialize twscrape requests
        self._tmp: str | None = None
        self.last_error = ""

    # ---------- lifecycle ----------
    async def start(self) -> None:
        # twscrape only speaks sqlite. Keep it in a throwaway OS temp dir (rebuilt from accounts.json each start,
        # deleted on stop). ALL real data lives in MongoDB.
        self._tmp = tempfile.mkdtemp(prefix="xgraph-twscrape-")
        self.api = API(f"{self._tmp}/accounts.db")
        try:
            await self._sync_accounts()
        except Exception as exc:  # noqa: BLE001
            log.error("accounts sync failed: %s", exc)

    def explain_error(self) -> str:
        """Plain-English reason for the last failed X call."""
        e = self.last_error
        if "rate limit" in e or "429" in e or "no account available" in e:
            return "X is rate-limiting our accounts right now."
        if "not found" in e or "404" in e:
            return "X could not find it (deleted or private)."
        if "401" in e or "403" in e or "unauthor" in e or "forbidden" in e or "suspend" in e or "locked" in e:
            return "the scraper account was refused by X (expired cookies or locked)."
        return "X did not answer."

    async def stop(self) -> None:
        if self._tmp:
            shutil.rmtree(self._tmp, ignore_errors=True)
            self._tmp = None

    def _read_accounts(self) -> list:
        path = self.s.accounts_path
        if not path.exists():
            log.warning("%s not found - scraping fails until you add accounts (cache still works)", path.name)
            return []
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            raise RuntimeError(f"{path.name} is not valid JSON: {exc}") from exc
        accounts = raw.get("accounts", raw) if isinstance(raw, dict) else raw
        if not isinstance(accounts, list):
            raise RuntimeError(f"{path.name} must contain an 'accounts' list.")
        return [a for a in accounts if isinstance(a, dict) and a.get("username")]

    async def _sync_accounts(self) -> None:
        """Mirror accounts.json into twscrape's internal DB (idempotent)."""
        accounts = self._read_accounts()
        ready = 0
        for acc in accounts:
            username = str(acc["username"]).strip()
            try:
                cookies = acc.get("cookies")
                if isinstance(cookies, dict):
                    cookies = json.dumps(cookies) if cookies else None
                elif isinstance(cookies, str):
                    cookies = cookies.strip() or None

                existing = await self.api.pool.get_account(username)
                if existing is None:
                    await self.api.pool.add_account(
                        username,
                        acc.get("password") or "_",
                        acc.get("email") or "_",
                        acc.get("email_password") or "_",
                        proxy=acc.get("proxy") or None,
                        cookies=cookies,
                        mfa_code=acc.get("mfa_code") or None,
                    )
                    log.info("added @%s from accounts.json", username)
                elif cookies:
                    await self.api.pool.add_account_cookies(username, cookies)
                    log.info("refreshed cookies for @%s", username)

                if acc.get("active") is False:
                    await self.api.pool.set_active(username, False)
                ready += 1
            except Exception as exc:  # noqa: BLE001
                log.error("skipping @%s: %s", username, exc)
        log.info("account pool ready: %s/%s", ready, len(accounts))

    # ---------- plumbing ----------
    def get_api(self) -> API:
        if self.api is None:
            raise HTTPException(503, "Scraper is still starting up. Try again in a second.")
        return self.api

    async def account_count(self) -> int:
        try:
            return len(await self.get_api().pool.accounts_info())
        except HTTPException:
            raise
        except Exception:  # noqa: BLE001
            return 0

    async def _call(self, label: str, fn: Callable[[], Awaitable]):
        """Serial + jitter + retry. Returns (result, ok)."""
        self.get_api()
        async with self.semaphore:
            for attempt in range(self.cfg["max_retries"]):
                try:
                    await asyncio.sleep(random.uniform(self.cfg["request_delay_min"], self.cfg["request_delay_max"]))
                    result = await fn()
                    await self.usage.add(1)
                    return result, True
                except Exception as exc:  # noqa: BLE001
                    err = str(exc).lower()
                    self.last_error = err
                    log.warning("%s failed (attempt %s): %s", label, attempt + 1, exc)
                    if "rate limit" in err or "429" in err or "no account available" in err:
                        log.warning("rate limit - cooling down %ss", self.cfg["rate_limit_cooldown_sec"])
                        await asyncio.sleep(self.cfg["rate_limit_cooldown_sec"])
                    else:
                        break
        return None, False

    # ---------- X calls ----------
    async def profile(self, username: str) -> tuple[dict | None, bool]:
        user, ok = await self._call(f"profile @{username}", lambda: self.get_api().user_by_login(username))
        return (user_to_dict(user) if user else None), ok

    async def posts(self, user_id: str, limit: int) -> tuple[list[dict], bool]:
        """Target's timeline = own posts + reposts + REPLIES the target wrote (X "Posts & replies" tab).
        That tab also returns the parent tweet of each reply (written by other people): drop those."""
        res, ok = await self._call(
            f"posts {user_id}", lambda: gather(self.get_api().user_tweets_and_replies(int(user_id), limit=limit)))
        if not ok:
            return [], False
        rows = [tweet_to_dict(t) for t in res]
        return [r for r in rows if r["user_id"] == str(user_id)], True

    async def replies(self, post_id: str, limit: int) -> tuple[list[dict], bool]:
        res, ok = await self._call(
            f"replies {post_id}", lambda: gather(self.get_api().tweet_replies(int(post_id), limit=limit)))
        return ([tweet_to_dict(t) for t in res] if ok else []), ok

    async def retweeters(self, post_id: str, limit: int) -> tuple[list[dict], bool]:
        res, ok = await self._call(
            f"retweeters {post_id}", lambda: gather(self.get_api().retweeters(int(post_id), limit=limit)))
        return ([user_to_dict(u) for u in res] if ok else []), ok

    async def search(self, query: str, limit: int) -> tuple[list[dict], bool]:
        res, ok = await self._call(f"search {query}", lambda: gather(self.get_api().search(query, limit=limit)))
        return ([tweet_to_dict(t) for t in res] if ok else []), ok
