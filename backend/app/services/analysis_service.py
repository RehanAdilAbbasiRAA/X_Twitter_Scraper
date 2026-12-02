"""Core logic.

For each target:  profile -> posts -> replies under posts (-> retweeters)   [MongoDB first]
Between targets:  `from:a @b` searches                                       [MongoDB first]
Then: stance per tweet (cached) -> interaction rows -> graph.

Every block is OPTIONAL and independent. Nothing the user did not tick runs or shows up:
  include_timeline  target's own posts -> mentions / replies / reposts made BY the target
  fetch_replies     others' replies under the target's posts
  fetch_retweeters  who reposted the target's posts
  pair_search       `from:a @b` between targets
Only pair_search ticked = no posts scraped at all.

Cache rules (posts): same/smaller limit = 0 calls. Older than ttl_seconds = ONE small call for NEW posts only,
merged in front of the cached timeline. Bigger limit = refetch (twscrape cannot resume a timeline).
"""
import asyncio
import logging
from itertools import combinations

from app.schemas.models import AnalysisOptions
from app.services.cache_service import CacheService
from app.services.graph_service import build_graph, summarize
from app.services.ollama_service import OllamaService
from app.services.scraper_service import ScraperService
from app.utils.helpers import avatar_proxy_url, classify_interaction, extract_topics

log = logging.getLogger(__name__)


def _recent(posts: list[dict], key: str, k: int) -> list[dict]:
    """Newest first (tweet ids grow with time), only posts that have something to read (replies / reposts).
    Same pick every run = cache stays valid."""
    return [p for p in sorted(posts, key=lambda p: -int(p["id"])) if p[key] > 0][:k]


def _row(id_, ts, sender, recipient, typ, content, url, post_id=None, source="timeline") -> dict:
    """source: timeline | replies | retweeters | pair  (UI uses it to show/hide groups without a new request)."""
    return {"id": id_, "timestamp": ts, "sender": sender, "recipient": recipient, "type": typ,
            "content": content, "tweet_url": url, "post_id": post_id, "sources": [source]}


def needs_posts(opts: AnalysisOptions) -> bool:
    return opts.include_timeline or opts.fetch_replies or opts.fetch_retweeters


class AnalysisService:
    def __init__(self, scraper: ScraperService, ollama: OllamaService, cache: CacheService):
        self.scraper = scraper
        self.ollama = ollama
        self.cache = cache

    # ---------- request accounting ----------
    @staticmethod
    def _live(stats: dict, kind: str) -> None:
        stats["live_calls"] += 1
        stats["by_kind"][kind] = stats["by_kind"].get(kind, 0) + 1

    def _why(self) -> str:
        return self.scraper.explain_error()

    # ---------- cache-first loader ----------
    async def _load(self, opts: AnalysisOptions, stats: dict, label: str, getter, scrape, saver):
        """getter(partial) -> cached | None ; scrape() -> (data, ok) ; saver(data)."""
        if opts.cache_only or not opts.refresh:
            cached = await getter(opts.cache_only)
            if cached is not None:
                stats["cached_calls"] += 1
                return cached
        if opts.cache_only:
            return []
        log.info("[SCRAPE] %s", label)
        data, ok = await scrape()
        self._live(stats, "replies" if label.startswith("replies") else "retweeters" if label.startswith("retweeters") else "search")
        if not ok:
            stats["failed"] += 1
            stats["warnings"].append(f"{label}: {self._why()} Older saved data is shown if any.")
            return data or await getter(True) or []
        await saver(data)
        return data

    async def get_profile(self, username: str, refresh: bool = False, cache_only: bool = False,
                          stats: dict | None = None) -> dict | None:
        stats = stats if stats is not None else {"cached_calls": 0, "live_calls": 0, "failed": 0, "by_kind": {}, "warnings": []}
        if cache_only or not refresh:
            cached = await self.cache.get_profile(username, stale=cache_only)
            if cached:
                stats["cached_calls"] += 1
                return cached
        if cache_only:
            return None
        log.info("[SCRAPE] profile @%s", username)
        profile, ok = await self.scraper.profile(username)
        self._live(stats, "profile")
        if not ok:
            stats["failed"] += 1
            stats["warnings"].append(f"profile @{username}: {self._why()}")
            return await self.cache.get_profile(username, stale=True)
        elif profile is None:
            stats["warnings"].append(f"@{username}: account not found")
        else:
            await self.cache.save_profile(profile)
        return profile

    # ---------- posts: cache + new-post top-up ----------
    async def _topup_posts(self, h: str, profile: dict, state: dict, stats: dict) -> str:
        """Cheap check for NEW posts. Returns 'ok' (cache usable) or 'gap' (too many new posts: refetch)."""
        if self.cache.posts_checked_recently(state):
            return "ok"
        n = int(self.scraper.cfg.get("topup_posts", 20))
        log.info("[SCRAPE] new-post check @%s", h)
        fresh, ok = await self.scraper.posts(profile["id"], n)
        self._live(stats, "timeline")
        if not ok:
            stats["failed"] += 1
            stats["warnings"].append(f"@{h}: new-post check failed ({self._why()}). Showing saved posts.")
            return "ok"
        known = await self.cache.post_ids(h)
        new = [p for p in fresh if p["id"] not in known]
        if not new:
            await self.cache.touch(f"posts:{h}")
            return "ok"
        if len(new) >= n:  # whole window is new: unknown gap behind it
            return "gap"
        for p in new:
            p["owner"] = h
        await self.cache.prepend_posts(h, new, state)
        stats["new_posts"] = stats.get("new_posts", 0) + len(new)
        log.info("[CACHE] @%s +%s new posts merged", h, len(new))
        return "ok"

    async def _posts(self, h: str, profile: dict, opts: AnalysisOptions, stats: dict) -> list[dict]:
        limit = opts.posts_limit
        if opts.cache_only:
            return (await self.cache.get_posts(h, limit, True) or [])[:limit]
        state = await self.cache.posts_state(h)
        if not opts.refresh and self.cache.posts_cover(state, limit):
            if await self._topup_posts(h, profile, state, stats) == "ok":
                cached = await self.cache.get_posts(h, limit)
                if cached is not None:
                    stats["cached_calls"] += 1
                    return cached
        log.info("[SCRAPE] posts @%s (limit %s)", h, limit)
        data, ok = await self.scraper.posts(profile["id"], limit)
        self._live(stats, "timeline")
        if not ok:
            stats["failed"] += 1
            stats["warnings"].append(f"@{h}: could not read the timeline ({self._why()}).")
            return await self.cache.get_posts(h, limit, True) or []
        await self.cache.save_posts(h, limit, data)
        return data

    # ---------- per-target collection ----------
    async def _collect_target(self, h: str, opts: AnalysisOptions, stats: dict, rows: list, users: dict,
                              profiles: dict, post_counts: dict, post_items: dict) -> None:
        profile = await self.get_profile(h, opts.refresh, opts.cache_only, stats)
        if not profile:
            if opts.cache_only:
                stats["warnings"].append(f"@{h}: not in cache")
            return
        profiles[h] = profile
        users[h] = {"name": profile["name"], "avatar": profile["avatar"]}
        if not needs_posts(opts):
            return

        posts = await self._posts(h, profile, opts, stats)
        for p in posts:
            p["owner"] = h
        post_counts[h] = len(posts)
        # the recent items in X's own order (pinned first, then newest): the UI groups comments / reposts under them
        post_items[h] = [{"id": p["id"], "date": p["date"], "text": p["text"], "url": p["url"],
                          "is_retweet": p["is_retweet"], "rt_author": p["rt_author"], "reply_to": p["reply_to"],
                          "reply_count": p["reply_count"], "retweet_count": p["retweet_count"]} for p in posts]

        # owner's own timeline (free): retweets / replies / mentions made BY the target
        if opts.include_timeline:
            for p in posts:
                if p["is_retweet"] and p["rt_author"] and p["rt_author"] != h:
                    rows.append(_row(p["id"], p["date"], h, p["rt_author"], "Repost", p["text"], p["url"], p["id"], "timeline"))
                elif p["reply_to"] and p["reply_to"] != h:
                    rows.append(_row(p["id"], p["date"], h, p["reply_to"], "Reply", p["text"], p["url"], p["id"], "timeline"))
                elif not p["is_retweet"]:
                    for m in dict.fromkeys(p["mentions"]):
                        if m != h:
                            rows.append(_row(p["id"], p["date"], h, m, "Mention", p["text"], p["url"], p["id"], "timeline"))

        originals = [p for p in posts if not p["is_retweet"] and not p["reply_to"]]

        # replies from others under the target's posts
        if opts.fetch_replies:
            picked = _recent(originals, "reply_count", opts.replies_max_posts)
            for n, p in enumerate(picked, 1):
                log.info("[PROGRESS] @%s replies %s/%s", h, n, len(picked))
                replies = await self._load(
                    opts, stats, f"replies {p['id']}",
                    lambda partial, pid=p["id"]: self.cache.get_replies(pid, opts.replies_per_post, partial),
                    lambda pid=p["id"]: self.scraper.replies(pid, opts.replies_per_post),
                    lambda d, pid=p["id"]: self.cache.save_replies(h, pid, opts.replies_per_post, d),
                )
                for r in replies:
                    if r["sender"] == h:
                        continue  # owner's own thread replies
                    users.setdefault(r["sender"], {"name": r.get("name") or r["sender"], "avatar": r.get("avatar", "")})
                    rows.append(_row(r["id"], r["date"], r["sender"], r["reply_to"] or h, "Reply",
                                     r["text"], r["url"], p["id"], "replies"))

        # who retweeted the target's posts (opt-in)
        if opts.fetch_retweeters:
            picked_rt = _recent(originals, "retweet_count", opts.replies_max_posts)
            for p in picked_rt:
                rts = await self._load(
                    opts, stats, f"retweeters {p['id']}",
                    lambda partial, pid=p["id"]: self.cache.get_retweeters(pid, opts.retweeter_limit, partial),
                    lambda pid=p["id"]: self.scraper.retweeters(pid, opts.retweeter_limit),
                    lambda d, pid=p["id"]: self.cache.save_retweeters(h, pid, opts.retweeter_limit, d),
                )
                for u in rts:
                    if u["username"] == h:
                        continue
                    users.setdefault(u["username"], {"name": u.get("name") or u["username"], "avatar": u.get("avatar", "")})
                    rows.append(_row(f"{p['id']}-rt-{u['username']}", p["date"], u["username"], h, "Repost",
                                     p["text"], p["url"], p["id"], "retweeters"))

    async def _collect_pairs(self, opts: AnalysisOptions, stats: dict, handles: list[str], rows: list,
                             users: dict) -> None:
        """Direct target<->target interaction. Reads up to N tweets each way (N = the same number as the recent-activity setting)."""
        limit = opts.pair_limit or opts.posts_limit
        for a, b in combinations(handles, 2):
            for src, dst in ((a, b), (b, a)):
                q = f"from:{src} @{dst}"
                tweets = await self._load(
                    opts, stats, q,
                    lambda partial, q=q: self.cache.get_query(q, limit, partial),
                    lambda q=q: self.scraper.search(q, limit),
                    lambda d, q=q: self.cache.save_query(q, limit, d),
                )
                for t in tweets:
                    users.setdefault(t["sender"], {"name": t.get("name") or t["sender"], "avatar": t.get("avatar", "")})
                    rows.append(_row(t["id"], t["date"], t["sender"], dst, classify_interaction(t, dst),
                                     t["text"], t["url"], None, "pair"))

    # ---------- main ----------
    async def analyze(self, opts: AnalysisOptions) -> dict:
        stats = {"cached_calls": 0, "live_calls": 0, "failed": 0, "by_kind": {}, "warnings": [],
                 "cached_sentiments": 0, "new_sentiments": 0, "new_posts": 0}
        handles = opts.handles
        rows: list[dict] = []
        users: dict[str, dict] = {}
        profiles: dict[str, dict] = {}
        post_counts: dict[str, int] = {}
        post_items: dict[str, list] = {}

        if opts.pair_search and len(handles) < 2:
            stats["warnings"].append("Direct A <-> B search skipped: it needs 2 or more handles.")
            opts.pair_search = False

        for h in handles:
            await self._collect_target(h, opts, stats, rows, users, profiles, post_counts, post_items)
        found = [h for h in handles if h in profiles]
        if opts.pair_search and len(found) >= 2:
            await self._collect_pairs(opts, stats, found, rows, users)
        elif opts.pair_search:
            stats["warnings"].append("Direct A <-> B search skipped: fewer than 2 accounts were found.")

        # dedupe (tweet id, sender, recipient, type)
        seen, uniq = {}, []
        for r in rows:
            k = (r["id"], r["sender"], r["recipient"], r["type"])
            if k not in seen:
                seen[k] = r
                uniq.append(r)
            else:  # same tweet found by two collectors: remember both sources
                for s in r["sources"]:
                    if s not in seen[k]["sources"]:
                        seen[k]["sources"].append(s)
        rows = uniq

        await self._add_sentiment(rows, opts, stats)
        rows.sort(key=lambda r: r["timestamp"], reverse=True)

        graph = build_graph(rows, found, profiles, users, opts.top_n if opts.interactors_enabled else 0)
        avatars = {n["username"]: n["avatar"] for n in graph["nodes"]}

        # every user seen (targets + commenters) so the UI can draw ANY top-N without another call
        for u, info in users.items():
            avatars.setdefault(u, avatar_proxy_url((profiles.get(u) or {}).get("avatar") or info.get("avatar", ""), u))
        user_map = {u: {"name": (profiles.get(u) or {}).get("name") or info.get("name") or u, "avatar": avatars[u]}
                    for u, info in users.items()}

        return {
            "status": "success",
            "targets": found,
            "profiles": profiles,
            "count": len(rows),
            "interactions": rows,
            "stats": summarize(rows),
            "graph": graph,
            "avatars": avatars,
            "users": user_map,
            "posts_scraped": post_counts,
            "posts": post_items,
            "options": {  # what REALLY ran (after config.json feature switches)
                "posts_limit": opts.posts_limit, "include_timeline": opts.include_timeline,
                "fetch_replies": opts.fetch_replies, "replies_per_post": opts.replies_per_post,
                "replies_max_posts": opts.replies_max_posts, "fetch_retweeters": opts.fetch_retweeters,
                "pair_search": opts.pair_search, "pair_limit": opts.pair_limit, "with_sentiment": opts.with_sentiment,
            },
            "topics": extract_topics([r["content"] for r in rows if r["type"] != "Repost"], found),
            "cached": stats["live_calls"] == 0,
            "cache": {"enabled": self.cache.enabled, **stats},
        }

    async def _add_sentiment(self, rows: list[dict], opts: AnalysisOptions, stats: dict) -> None:
        if not opts.sentiment_enabled:  # feature off: no Ollama, no keywords
            for r in rows:
                r["sentiment"] = "Neutral"
            return
        tag = self.ollama.cache_tag(opts.with_sentiment)
        scored = [r for r in rows if r["type"] != "Repost"]
        for r in rows:
            if r["type"] == "Repost":
                r["sentiment"] = "Neutral"  # a retweet has no stance text of its own

        keys = [f"{r['id']}:{r['sender']}>{r['recipient']}:{tag}" for r in scored]
        labels = await self.cache.get_sentiments(keys)
        todo = [(k, r) for k, r in zip(keys, scored) if k not in labels]
        stats["cached_sentiments"] = len(scored) - len(todo)
        stats["new_sentiments"] = len(todo)

        if todo:
            log.info("[STANCE] %s tweets (%s cached, llm=%s)", len(todo), stats["cached_sentiments"],
                     opts.with_sentiment)
            results = await asyncio.gather(*[
                self.ollama.relational_sentiment(r["content"], r["recipient"], r["sender"], opts.with_sentiment)
                for _, r in todo
            ])
            to_save = {}
            for (k, _), (label, cacheable) in zip(todo, results):
                labels[k] = label
                if cacheable:
                    to_save[k] = label
            await self.cache.save_sentiments(to_save)

        for k, r in zip(keys, scored):
            r["sentiment"] = labels[k]

    # ---------- plan (free) ----------
    def _secs(self, items: int) -> float:
        """Seconds for one X call that reads `items` tweets (X pages ~est_page_size items per request)."""
        c = self.scraper.cfg
        return c["est_base_seconds"] + -(-max(items, 1) // c["est_page_size"]) * c["est_page_seconds"]

    async def plan(self, opts: AnalysisOptions) -> dict:
        """Estimate X calls + time from what is NOT yet in MongoDB. Spends nothing."""
        if opts.cache_only:
            return {"users": [], "estimated_calls": 0, "estimated_seconds": 0, "note": "cache only: no X calls"}
        users, calls, secs = [], 0, 0.0
        base = self.scraper.cfg["est_base_seconds"]
        pair_limit = opts.pair_limit or opts.posts_limit
        topup = int(self.scraper.cfg.get("topup_posts", 20))
        for h in opts.handles:
            n, s = 0, 0.0
            if await self.cache.get_profile(h) is None:
                n, s = n + 1, s + base
            if needs_posts(opts):
                state = await self.cache.posts_state(h)
                if opts.refresh or not self.cache.posts_cover(state, opts.posts_limit):
                    n, s = n + 1, s + self._secs(opts.posts_limit)
                    # worst case: every recent post has replies / reposts
                    if opts.fetch_replies:
                        n, s = n + opts.replies_max_posts, s + opts.replies_max_posts * self._secs(opts.replies_per_post)
                    if opts.fetch_retweeters:
                        n, s = n + opts.replies_max_posts, s + opts.replies_max_posts * self._secs(opts.retweeter_limit)
                else:
                    if not self.cache.posts_checked_recently(state):
                        n, s = n + 1, s + self._secs(topup)
                    posts = await self.cache.get_posts(h, opts.posts_limit) or []
                    originals = [p for p in posts if not p["is_retweet"] and not p.get("reply_to")]
                    if opts.fetch_replies:
                        for p in _recent(originals, "reply_count", opts.replies_max_posts):
                            if opts.refresh or await self.cache.get_replies(p["id"], opts.replies_per_post) is None:
                                n, s = n + 1, s + self._secs(opts.replies_per_post)
                    if opts.fetch_retweeters:
                        for p in _recent(originals, "retweet_count", opts.replies_max_posts):
                            if opts.refresh or await self.cache.get_retweeters(p["id"], opts.retweeter_limit) is None:
                                n, s = n + 1, s + self._secs(opts.retweeter_limit)
            users.append({"username": h, "calls": n})
            calls += n
            secs += s
        if opts.pair_search and len(opts.handles) >= 2:
            for a, b in combinations(opts.handles, 2):
                for src, dst in ((a, b), (b, a)):
                    if opts.refresh or await self.cache.get_query(f"from:{src} @{dst}", pair_limit) is None:
                        calls += 1
                        secs += self._secs(pair_limit)
        return {"users": users, "estimated_calls": calls, "estimated_seconds": round(secs),
                "note": "Upper bound for new data only. X speed varies."}
