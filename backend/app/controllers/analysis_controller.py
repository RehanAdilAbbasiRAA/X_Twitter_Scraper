import logging

from fastapi import HTTPException, Request

from app.config import Settings
from app.schemas.models import AnalysisOptions, OllamaRequest
from app.services.analysis_service import AnalysisService
from app.services.cache_service import CacheService
from app.services.ollama_service import OllamaService, OllamaUnavailable
from app.services.scraper_service import ScraperService
from app.utils.helpers import avatar_proxy_url, normalize_handle, parse_handles

log = logging.getLogger(__name__)


class AnalysisController:
    def __init__(self, settings: Settings, analysis: AnalysisService, scraper: ScraperService,
                 ollama: OllamaService, cache: CacheService):
        self.s = settings
        self.analysis = analysis
        self.scraper = scraper
        self.ollama = ollama
        self.cache = cache

    def _prepare(self, opts: AnalysisOptions) -> AnalysisOptions:
        c = self.s.scrape
        opts.handles = parse_handles(",".join(opts.handles))
        if not opts.handles:
            raise HTTPException(400, "At least one handle is required.")
        if len(opts.handles) > c["max_users_per_request"]:
            raise HTTPException(422, f"max {c['max_users_per_request']} handles per request")
        if opts.cache_only and opts.refresh:
            raise HTTPException(422, "'Cache only' and 'Force refresh' contradict each other. Pick one.")
        opts.posts_limit = max(1, min(opts.posts_limit, c["max_limit"]))
        opts.replies_per_post = max(1, min(opts.replies_per_post, c["max_replies_per_post"]))
        opts.retweeter_limit = max(1, min(opts.retweeter_limit, c["max_replies_per_post"]))
        opts.top_n = max(1, min(opts.top_n, c["max_top_n"]))
        # ONE number controls how far back we look: the newest N items per account.
        # Replies / reposts are read under those same N items; Direct A<->B reads up to N tweets each way.
        opts.replies_max_posts = opts.posts_limit
        opts.pair_limit = opts.posts_limit
        # master switches from config.json: false = feature does not run at all
        f = self.s.features
        opts.fetch_replies = opts.fetch_replies and f["replies"]
        opts.fetch_retweeters = opts.fetch_retweeters and f["retweeters"]
        opts.pair_search = opts.pair_search and f["pair_search"]
        opts.sentiment_enabled = f["sentiment"]
        opts.interactors_enabled = f["interactors"]
        return opts

    async def analyze(self, opts: AnalysisOptions) -> dict:
        opts = self._prepare(opts)
        if not opts.cache_only and not await self.scraper.account_count():
            raise HTTPException(503, "No accounts loaded. Add at least one account to accounts.json and restart.")
        try:
            result = await self.analysis.analyze(opts)
            result["features"] = self.s.features
            return result
        except HTTPException:
            raise
        except Exception as exc:  # noqa: BLE001
            log.exception("analysis failed")
            raise HTTPException(500, str(exc))

    async def plan(self, opts: AnalysisOptions) -> dict:
        return await self.analysis.plan(self._prepare(opts))

    async def profile(self, username: str, refresh: bool) -> dict:
        u = normalize_handle(username)
        if not u:
            raise HTTPException(400, "username required")
        stats = {"cached_calls": 0, "live_calls": 0, "warnings": []}
        profile = await self.analysis.get_profile(u, refresh, False, stats)
        if not profile:
            raise HTTPException(404, "; ".join(stats["warnings"]) or f"@{u} not found")
        return {**profile, "avatar_url": avatar_proxy_url(profile.get("avatar", ""), u), "cached": stats["live_calls"] == 0}

    async def ollama_analyze(self, body: OllamaRequest) -> dict:
        if not self.s.features["ollama_inspector"]:
            raise HTTPException(404, "ollama_inspector is disabled in config.json (features)")
        text = (body.text or "").strip()
        if not text:
            raise HTTPException(400, "'text' is required.")
        try:
            return await self.ollama.analyze_text(text, body.target, body.commenter)
        except OllamaUnavailable as exc:
            raise HTTPException(503, str(exc))

    async def cache_list(self) -> dict:
        return await self.cache.list()

    async def cache_delete_user(self, username: str) -> dict:
        u = normalize_handle(username)
        return {"username": u, "deleted": await self.cache.delete_user(u)}

    async def cache_clear(self) -> dict:
        return {"deleted": await self.cache.clear()}


def get_analysis_controller(request: Request) -> AnalysisController:
    return request.app.state.analysis_controller
