"""Local Ollama: model resolution, relational stance, free-text analysis."""
import asyncio
import json
import logging
import os
import shutil
import subprocess
from urllib.parse import urlparse

import httpx
from ollama import AsyncClient

from app.config import Settings
from app.utils.helpers import keyword_fallback_sentiment

log = logging.getLogger(__name__)

SENTIMENT_MAP = {
    "positive": "Friendly",
    "negative": "Hostile",
    "sarcastic/hostile": "Hostile",
    "sarcastic": "Hostile",
    "hostile": "Hostile",
    "inquisitive": "Neutral",
    "neutral": "Neutral",
}


class OllamaUnavailable(Exception):
    pass


class OllamaService:
    def __init__(self, settings: Settings):
        self.cfg = settings.ollama
        self.supports_thinking = False
        self.semaphore = asyncio.Semaphore(self.cfg["max_parallel"])

    @property
    def enabled(self) -> bool:
        return bool(self.cfg["enabled"])

    @property
    def model(self) -> str:
        return self.cfg["model"]

    def cache_tag(self, use_llm: bool = True) -> str:
        """Part of the sentiment cache key: new model = fresh labels."""
        return self.model if (self.enabled and use_llm) else "keyword"

    # ---------- startup ----------
    async def _fetch_installed(self) -> dict:
        async with httpx.AsyncClient(timeout=5.0) as client:
            res = await client.get(f"{self.cfg['host'].rstrip('/')}/api/tags")
            res.raise_for_status()
            return {m.get("name", ""): m.get("capabilities") or [] for m in res.json().get("models", [])}

    async def _auto_start(self) -> bool:
        """Ollama not answering: start `ollama serve` ourselves (config ollama.auto_start) and wait for it."""
        exe = shutil.which("ollama")
        if not exe:
            log.warning("auto_start: the `ollama` command was not found. Install Ollama from https://ollama.com/download")
            return False
        env = dict(os.environ)
        env["OLLAMA_HOST"] = urlparse(self.cfg["host"]).netloc or "127.0.0.1:11434"  # listen exactly where config says
        log.info("Ollama is not running: starting `ollama serve` on %s ...", env["OLLAMA_HOST"])
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        try:
            subprocess.Popen([exe, "serve"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                             creationflags=flags)
        except OSError as exc:
            log.warning("auto_start failed: %s", exc)
            return False
        for _ in range(int(self.cfg["start_wait_seconds"])):
            await asyncio.sleep(1)
            try:
                await self._fetch_installed()
                return True
            except Exception:  # noqa: BLE001
                continue
        log.warning("auto_start: Ollama did not answer within %ss", self.cfg["start_wait_seconds"])
        return False

    async def resolve_model(self) -> None:
        """Keep configured model if installed, else fall back to an installed one."""
        if not self.enabled:
            return
        try:
            installed = await self._fetch_installed()
        except Exception as exc:  # noqa: BLE001
            installed = None
            if self.cfg["auto_start"] and await self._auto_start():
                try:
                    installed = await self._fetch_installed()
                except Exception as exc2:  # noqa: BLE001
                    exc = exc2
            if installed is None:
                log.warning("cannot reach Ollama at %s (%s). Keyword fallback in use.", self.cfg["host"], exc)
                return

        if not installed:
            log.warning("no Ollama models installed. Run: ollama pull llama3.2")
            return

        wanted = self.cfg["model"]
        if wanted in installed:
            log.info("Ollama model: %s", wanted)
        elif f"{wanted}:latest" in installed:
            self.cfg["model"] = f"{wanted}:latest"
            log.info("Ollama model: %s", self.cfg["model"])
        else:
            def rank(name: str) -> tuple:
                lower = name.lower()
                general = any(k in lower for k in ("llama", "gemma", "mistral", "phi", "qwen"))
                coder = "coder" in lower
                return (general and not coder, not coder, -len(name))

            fallback = sorted(installed, key=rank, reverse=True)[0]
            self.cfg["model"] = fallback
            log.warning("'%s' not installed, falling back to '%s' (ollama pull %s)", wanted, fallback, wanted)

        self.supports_thinking = "thinking" in installed.get(self.cfg["model"], [])
        if self.supports_thinking:
            log.info("thinking model detected - reasoning tokens disabled")

    # ---------- chat ----------
    async def _chat_json(self, system_prompt: str, user_prompt: str, num_predict: int) -> dict:
        async with self.semaphore:
            client = AsyncClient(host=self.cfg["host"], timeout=self.cfg["timeout_sec"])
            kwargs = {"think": False} if self.supports_thinking else {}
            response = await client.chat(
                model=self.cfg["model"],
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                format="json",
                options={"temperature": 0.0, "num_predict": num_predict},
                keep_alive=self.cfg["keep_alive"],
                **kwargs,
            )
            return json.loads(response.message.content.strip())

    async def relational_sentiment(self, text: str, target: str, commenter: str, use_llm: bool = True) -> tuple[str, bool]:
        """Return (label, cacheable). Failures fall back to keywords and are not cached."""
        if not self.enabled or not use_llm:
            return keyword_fallback_sentiment(text), True

        system_prompt = f"""You are an expert OSINT social media intelligence analyst specializing in political discourse (English, Urdu, and Roman Urdu).

Your task is to classify the interpersonal relationship/stance of the COMMENTER toward the target (@{target}) based on their text.

Classification Rules:
- "Friendly": The commenter agrees with, supports, defends, validates, or shares the same side/narrative as @{target}.
- "Hostile": The commenter opposes, mocks, insults, fact-checks aggressively, denies, or uses sarcasm/taunts against @{target}.
- "Neutral": Purely informational, unrelated, or ambiguous statements.

Respond ONLY with a valid JSON object in this exact format:
{{"sentiment": "Friendly" | "Hostile" | "Neutral"}}"""
        user_prompt = f"""Target Account: @{target}
Interaction from @{commenter}: "{text}"
Determine @{commenter}'s stance toward @{target}."""

        try:
            parsed = await self._chat_json(system_prompt, user_prompt, num_predict=30)
            label = str(parsed.get("sentiment", "Neutral")).capitalize()
            return (label if label in ("Hostile", "Friendly", "Neutral") else "Neutral"), True
        except Exception as exc:  # noqa: BLE001
            log.warning("Ollama error, keyword fallback: %s", exc)
            return keyword_fallback_sentiment(text), False

    async def analyze_text(self, text: str, target: str | None, commenter: str | None) -> dict:
        if not self.enabled:
            raise OllamaUnavailable("Ollama is disabled in config.json (ollama.enabled).")

        system_prompt = """You are a social media discourse analyst. Read the post and return ONLY a JSON object in this exact shape:
{"label": "Positive" | "Negative" | "Neutral" | "Sarcastic/Hostile" | "Inquisitive", "score": 0.0, "summary": "one short sentence"}"""
        user_prompt = f"""Target: @{target or 'unknown'}
Author: @{commenter or 'unknown'}
Post: "{text}" """

        try:
            parsed = await self._chat_json(system_prompt, user_prompt, num_predict=200)
        except Exception as exc:  # noqa: BLE001
            raise OllamaUnavailable(f"Local Ollama unavailable: {exc}") from exc

        label = str(parsed.get("label", "Neutral"))
        try:
            score = round(float(parsed.get("score", 0)), 2)
        except (TypeError, ValueError):
            score = 0.0
        return {
            "label": label,
            "score": score,
            "summary": str(parsed.get("summary", "")),
            "sentiment": SENTIMENT_MAP.get(label.lower(), "Neutral"),
            "model": self.model,
        }