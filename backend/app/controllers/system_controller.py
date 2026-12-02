import httpx
from fastapi import Request
from fastapi.responses import Response

from app.config import Settings
from app.db import Usage
from app.services.cache_service import CacheService
from app.services.ollama_service import OllamaService
from app.services.scraper_service import ScraperService

AVATAR_HOST_SUFFIX = "twimg.com"  # only proxy X images (no open proxy)


class SystemController:
    def __init__(self, settings: Settings, scraper: ScraperService, ollama: OllamaService, cache: CacheService,
                 usage: Usage):
        self.usage = usage
        self.s = settings
        self.scraper = scraper
        self.ollama = ollama
        self.cache = cache

    def public_config(self) -> dict:
        """Non-secret settings the UI may see."""
        return {
            "ollama": {"model": self.ollama.model, "enabled": self.ollama.enabled},
            "scrape": {
                "default_limit": self.s.scrape["default_limit"],
                "max_limit": self.s.scrape["max_limit"],
                "max_replies_per_post": self.s.scrape["max_replies_per_post"],
                "max_users_per_request": self.s.scrape["max_users_per_request"],
                "est_base_seconds": self.s.scrape["est_base_seconds"],
                "est_page_seconds": self.s.scrape["est_page_seconds"],
                "est_page_size": self.s.scrape["est_page_size"],
            },
            "features": self.s.features,
            "queue": {"poll_seconds": self.s.queue["poll_seconds"], "max_waiting": self.s.queue["max_waiting"]},
            "cache": {"enabled": self.cache.enabled, "ttl_seconds": self.s.cache_ttl, "replies_ttl_seconds": self.s.cache["replies_ttl_seconds"]},
        }

    async def usage_today(self) -> dict:
        return await self.usage.today()

    async def health(self) -> dict:
        try:
            accounts = await self.scraper.account_count()
        except Exception:  # noqa: BLE001
            accounts = 0
        return {"status": "ok", "accounts": accounts, "mongo": self.cache.enabled}

    async def avatar(self, url: str) -> Response:
        host = httpx.URL(url).host if url.startswith("https://") else ""
        if not host or not (host == AVATAR_HOST_SUFFIX or host.endswith("." + AVATAR_HOST_SUFFIX)):
            return Response(status_code=404)
        try:
            async with httpx.AsyncClient() as client:
                res = await client.get(url, follow_redirects=True, timeout=5.0)
                if res.status_code == 200:
                    return Response(
                        content=res.content,
                        media_type=res.headers.get("content-type", "image/jpeg"),
                        headers={"Cache-Control": "public, max-age=86400"},
                    )
        except Exception:  # noqa: BLE001
            pass
        return Response(status_code=404)


def get_system_controller(request: Request) -> SystemController:
    return request.app.state.system_controller
