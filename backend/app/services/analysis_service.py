"""Core logic.

For each target:  profile -> posts -> replies under posts (-> retweeters)   [MongoDB first]
Between targets:  `from:a @b` searches                                       [MongoDB first]
Then: stance per tweet (cached) -> interaction rows -> graph.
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


def _pick(posts: list[dict], key: str, k: int) -> list[dict]:
    """The k posts with the most replies/retweets. Same pick every run = cache stays valid."""
    return sorted(posts, key=lambda p: (-p[key], p["id"]))[:k]


def _row(id_, ts, sender, recipient, typ, content, url, post_id=None) -> dict:
    return {"id": id_, "timestamp": ts, "sender": sender, "recipient": recipient, "type": typ,
            "content": content, "tweet_url": url, "post_id": post_id}


class AnalysisService:
    def __init__(self, scraper: ScraperService, ollama: OllamaService, cache: CacheService):
        self.scraper = scraper
        self.ollama = ollama
        self.cache = cache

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
        stats["live_calls"] += 1
        if not ok:
            stats["warnings"].append(f"{label}: fetch failed (not cached)")
            return data or []
        await saver(data)
        return data

    async def get_profile(self, username: str, refresh: bool = False, cache_only: bool = False,
                          stats: dict | None = None) -> dict | None:
        stats = stats if stats is not None else {"cached_calls": 0, "live_calls": 0, "warnings": []}
        if cache_only or not refresh:
            cached = await self.cache.get_profile(username)
            if cached:
                stats["cached_calls"] += 1
                return cached
        if cache_only:
            return None
        log.info("[SCRAPE] profile @%s", username)
        profile, ok = await self.scraper.profile(username)
        stats["live_calls"] += 1
        if not ok:
            stats["warnings"].append(f"profile @{username}: fetch failed")
        elif profile is None:
            stats["warnings"].append(f"@{username}: account not found")
        else:
            await self.cache.save_profile(profile)
        return profile

    # ---------- per-target collection ----------
    async def _collect_target(self, h: str, opts: AnalysisOptions, stats: dict, rows: list, users: dict,
                              profiles: dict) -> None:
        profile = await self.get_profile(h, opts.refresh, opts.cache_only, stats)
        if not profile:
            if opts.cache_only:
                stats["warnings"].append(f"@{h}: not in cache")
            return
        profiles[h] = profile
        users[h] = {"name": profile["name"], "avatar": profile["avatar"]}

        posts = await self._load(
            opts, stats, f"posts @{h}",
            lambda partial: self.cache.get_posts(h, opts.posts_limit, partial),
            lambda: self.scraper.posts(profile["id"], opts.posts_limit),
            lambda d: self.cache.save_posts(h, opts.posts_limit, d),
        )
        for p in posts:
            p["owner"] = h

        # owner's own timeline (free): retweets / replies / mentions made by the target
        for p in posts:
            if p["is_retweet"] and p["rt_author"] and p["rt_author"] != h:
                rows.append(_row(p["id"], p["date"], h, p["rt_author"], "Retweet", p["text"], p["url"], p["id"]))
            elif p["reply_to"] and p["reply_to"] != h:
                rows.append(_row(p["id"], p["date"], h, p["reply_to"], "Direct Reply", p["text"], p["url"], p["id"]))
            elif not p["is_retweet"]:
                for m in dict.fromkeys(p["mentions"]):
                    if m != h:
                        rows.append(_row(p["id"], p["date"], h, m, "Mention", p["text"], p["url"], p["id"]))

        originals = [p for p in posts if not p["is_retweet"] and not p["reply_to"]]

        # replies from others under the target's posts
        if opts.fetch_replies:
            picked = [p for p in _pick(originals, "reply_count", opts.replies_max_posts)
                      if p["reply_count"] > 0 or opts.cache_only]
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
                    rows.append(_row(r["id"], r["date"], r["sender"], r["reply_to"] or h, "Direct Reply",
                                     r["text"], r["url"], p["id"]))

        # who retweeted the target's posts (opt-in)
        if opts.fetch_retweeters:
            picked_rt = [p for p in _pick(originals, "retweet_count", opts.replies_max_posts)
                         if p["retweet_count"] > 0 or opts.cache_only]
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
                    rows.append(_row(f"{p['id']}-rt-{u['username']}", p["date"], u["username"], h, "Retweet",
                                     p["text"], p["url"], p["id"]))

    async def _collect_pairs(self, opts: AnalysisOptions, stats: dict, handles: list[str], rows: list,
                             users: dict) -> None:
        """Direct target<->target interaction beyond the scraped post window."""
        limit = max(20, opts.posts_limit)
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
                    users.setdefault(t["sender"], {"name": t.get("name") or t["sender"],
                                                   "avatar": t.get("avatar", "")})
                    rows.append(_row(t["id"], t["date"], t["sender"], dst, classify_interaction(t, dst),
                                     t["text"], t["url"]))

    # ---------- main ----------
    async def analyze(self, opts: AnalysisOptions) -> dict:
        stats = {"cached_calls": 0, "live_calls": 0, "warnings": [],
                 "cached_sentiments": 0, "new_sentiments": 0}
        handles = opts.handles
        rows: list[dict] = []
        users: dict[str, dict] = {}
        profiles: dict[str, dict] = {}

        for h in handles:
            await self._collect_target(h, opts, stats, rows, users, profiles)
        found = [h for h in handles if h in profiles]
        if opts.pair_search and len(found) >= 2:
            await self._collect_pairs(opts, stats, found, rows, users)

        # dedupe (tweet id, sender, recipient, type)
        seen, uniq = set(), []
        for r in rows:
            k = (r["id"], r["sender"], r["recipient"], r["type"])
            if k not in seen:
                seen.add(k)
                uniq.append(r)
        rows = uniq

        await self._add_sentiment(rows, opts, stats)
        rows.sort(key=lambda r: r["timestamp"], reverse=True)

        graph = build_graph(rows, found, profiles, users, opts.top_n if opts.interactors_enabled else 0)
        avatars = {n["username"]: n["avatar"] for n in graph["nodes"]}

        return {
            "status": "success",
            "targets": found,
            "profiles": profiles,
            "count": len(rows),
            "interactions": rows,
            "stats": summarize(rows),
            "graph": graph,
            "avatars": avatars,
            "topics": extract_topics([r["content"] for r in rows if r["type"] != "Retweet"], found),
            "cached": stats["live_calls"] == 0,
            "cache": {"enabled": self.cache.enabled, **stats},
        }

    async def _add_sentiment(self, rows: list[dict], opts: AnalysisOptions, stats: dict) -> None:
        if not opts.sentiment_enabled:  # feature off: no Ollama, no keywords
            for r in rows:
                r["sentiment"] = "Neutral"
            return
        tag = self.ollama.cache_tag(opts.with_sentiment)
        scored = [r for r in rows if r["type"] != "Retweet"]
        for r in rows:
            if r["type"] == "Retweet":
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
    async def plan(self, opts: AnalysisOptions) -> dict:
        """Estimate X calls from what is NOT yet in MongoDB. Spends nothing."""
        users, total = [], 0
        for h in opts.handles:
            calls = 0
            if await self.cache.get_profile(h) is None:
                calls += 1
            posts = await self.cache.get_posts(h, opts.posts_limit)
            if posts is None:
                calls += 1
                calls += opts.replies_max_posts if opts.fetch_replies else 0     # worst case
                calls += opts.replies_max_posts if opts.fetch_retweeters else 0
            else:
                originals = [p for p in posts if not p["is_retweet"] and not p.get("reply_to")]
                for p in _pick(originals, "reply_count", opts.replies_max_posts):
                    if opts.fetch_replies and p["reply_count"] > 0 and \
                            await self.cache.get_replies(p["id"], opts.replies_per_post) is None:
                        calls += 1
                for p in _pick(originals, "retweet_count", opts.replies_max_posts):
                    if opts.fetch_retweeters and p["retweet_count"] > 0 and \
                            await self.cache.get_retweeters(p["id"], opts.retweeter_limit) is None:
                        calls += 1
            users.append({"username": h, "calls": calls})
            total += calls
        pair_calls = 0
        if opts.pair_search and len(opts.handles) >= 2:
            limit = max(20, opts.posts_limit)
            for a, b in combinations(opts.handles, 2):
                for src, dst in ((a, b), (b, a)):
                    if await self.cache.get_query(f"from:{src} @{dst}", limit) is None:
                        pair_calls += 1
        total += pair_calls
        avg = (self.scraper.cfg["request_delay_min"] + self.scraper.cfg["request_delay_max"]) / 2
        return {"users": users, "pair_search_calls": pair_calls, "estimated_calls": total,
                "estimated_seconds": round(total * avg), "note": "upper bound when posts not cached yet"}
