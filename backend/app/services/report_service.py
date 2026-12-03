"""AI relationship report: how do the chosen handles talk to each other?

Input comes from the browser (already-collected interactions, so no X requests and no database reads):
  per pair of handles -> counts, sentiment counts and a few recent sample tweets each way.
Steps (local Ollama, JSON answers):
  1. every pair with interactions -> tone + topics + 2-3 sentence summary
  2. every handle -> one paragraph about how it relates to all the others (built from step 1 text)
  3. overall picture of the whole group
If Ollama is down, a plain counting summary is returned instead (source = "basic").
Optional config.json block (defaults used when missing):
  "report": {"max_pending": 3, "samples_per_direction": 12, "cache_seconds": 3600, "busy_message": "..."}
"""
import asyncio
import hashlib
import json
import logging
import time

from fastapi import HTTPException
from pydantic import BaseModel

log = logging.getLogger(__name__)

TONES = {"friendly", "hostile", "mixed", "neutral"}


class ReportSample(BaseModel):
    sender: str
    recipient: str
    type: str = ""
    sentiment: str = "Neutral"
    text: str = ""


class ReportPair(BaseModel):
    a: str
    b: str
    a_to_b: int = 0
    b_to_a: int = 0
    types: dict[str, int] = {}
    sentiments: dict[str, int] = {}
    samples: list[ReportSample] = []


class ReportRequest(BaseModel):
    handles: list[str]
    pairs: list[ReportPair]


def basic_tone(s: dict) -> str:
    h, f = s.get("Hostile", 0), s.get("Friendly", 0)
    if h == 0 and f == 0:
        return "neutral"
    if h and f and min(h, f) / max(h, f) > 0.5:
        return "mixed"
    return "hostile" if h > f else "friendly"


def basic_summary(p: ReportPair) -> str:
    total = p.a_to_b + p.b_to_a
    names = {"Reply": ("reply", "replies"), "Mention": ("mention", "mentions"), "Repost": ("repost", "reposts")}
    kinds = ", ".join(f"{n} {names.get(k, (k.lower(), k.lower() + 's'))[0 if n == 1 else 1]}" for k, n in p.types.items() if n) or "no tweets"
    tone = basic_tone(p.sentiments)
    return (f"@{p.a} wrote {p.a_to_b} and @{p.b} wrote {p.b_to_a} ({total} in total: {kinds}). "
            f"Overall tone: {tone} ({p.sentiments.get('Friendly', 0)} friendly, {p.sentiments.get('Hostile', 0)} hostile, "
            f"{p.sentiments.get('Neutral', 0)} neutral).")


class ReportService:
    def __init__(self, ollama, cfg: dict | None = None):
        cfg = cfg or {}
        self.ollama = ollama
        self.max_pending = int(cfg.get("max_pending", 3))
        self.per_dir = int(cfg.get("samples_per_direction", 12))
        self.cache_seconds = int(cfg.get("cache_seconds", 3600))
        self.busy_message = cfg.get("busy_message", "The report generator is busy right now. Please try again in a minute or two.")
        self._lock = asyncio.Semaphore(1)
        self._pending = 0
        self._cache: dict[str, tuple[float, dict]] = {}

    # ---------- LLM ----------
    async def _ask(self, system: str, user: str, tokens: int) -> dict | None:
        if not self.ollama.enabled:
            return None
        try:
            return await self.ollama._chat_json(system, user, tokens)  # noqa: SLF001
        except Exception as exc:  # noqa: BLE001
            log.warning("report: Ollama failed (%s)", exc)
            return None

    async def _pair(self, p: ReportPair) -> dict:
        base = {"a": p.a, "b": p.b, "a_to_b": p.a_to_b, "b_to_a": p.b_to_a, "types": p.types, "sentiments": p.sentiments}
        if p.a_to_b + p.b_to_a == 0:
            return {**base, "tone": "none", "topics": [], "summary": f"@{p.a} and @{p.b} have no direct interactions in the collected data.", "source": "basic"}
        lines = []
        for s in p.samples:
            if s.type == "Repost" or not s.text.strip():
                continue
            lines.append(f"@{s.sender} -> @{s.recipient} ({s.type}, stance {s.sentiment}): {s.text[:280]}")
        system = ("You are a careful social-media analyst (English, Urdu, Roman Urdu). You see tweets exchanged between two accounts. "
                  "Describe how they relate. Answer ONLY with JSON: "
                  '{"tone": "friendly" | "hostile" | "mixed" | "neutral", "topics": ["max 4 short topics"], '
                  '"summary": "2-3 plain sentences: what they talk about, who initiates, is it friendly or a fight"}. '
                  "Use only what the tweets show. Do not invent facts.")
        user = (f"Accounts: @{p.a} and @{p.b}\nCounts: @{p.a} to @{p.b}: {p.a_to_b}, @{p.b} to @{p.a}: {p.b_to_a}. "
                f"Types: {p.types}. Stance counts: {p.sentiments}.\nRecent tweets:\n" + ("\n".join(lines) or "(only reposts, no text)"))
        out = await self._ask(system, user, 320)
        if not out:
            return {**base, "tone": basic_tone(p.sentiments), "topics": [], "summary": basic_summary(p), "source": "basic"}
        tone = str(out.get("tone", "")).lower()
        topics = [str(t)[:40] for t in (out.get("topics") or [])][:4] if isinstance(out.get("topics"), list) else []
        return {**base, "tone": tone if tone in TONES else basic_tone(p.sentiments), "topics": topics,
                "summary": str(out.get("summary") or basic_summary(p))[:700], "source": "ollama"}

    async def _handle(self, h: str, pairs: list[dict]) -> dict:
        mine = [p for p in pairs if h in (p["a"], p["b"])]
        active = [p for p in mine if p["a_to_b"] + p["b_to_a"] > 0]
        if not active:
            return {"handle": h, "summary": f"@{h} has no direct interactions with the other selected handles.", "source": "basic"}
        facts = "\n".join(f"- with @{p['b'] if p['a'] == h else p['a']}: {p['a_to_b'] + p['b_to_a']} interactions, tone {p['tone']}. {p['summary']}" for p in active)
        basic = "; ".join(f"@{p['b'] if p['a'] == h else p['a']}: {p['a_to_b'] + p['b_to_a']} interactions, {p['tone']}" for p in active)
        out = await self._ask(
            "You summarise how one social-media account relates to a group of other accounts, using the facts given. "
            'Answer ONLY with JSON {"summary": "3-4 plain sentences: who they talk to most, who is friendly, who is in conflict"}. Do not invent facts.',
            f"Account: @{h}\nFacts:\n{facts}", 300)
        if out and out.get("summary"):
            return {"handle": h, "summary": str(out["summary"])[:900], "source": "ollama"}
        return {"handle": h, "summary": f"@{h} interacts with: {basic}.", "source": "basic"}

    async def _overall(self, handles: list[str], pairs: list[dict]) -> dict:
        active = [p for p in pairs if p["a_to_b"] + p["b_to_a"] > 0]
        if not active:
            return {"summary": "None of the selected handles interact with each other directly in the collected data.", "source": "basic"}
        facts = "\n".join(f"- @{p['a']} and @{p['b']}: {p['a_to_b'] + p['b_to_a']} interactions, tone {p['tone']}. {p['summary']}" for p in active)
        out = await self._ask(
            "You describe the overall picture of a group of social-media accounts from facts about each pair. "
            'Answer ONLY with JSON {"summary": "3-5 plain sentences: strongest relationships, groups that are friendly, conflicts"}. Do not invent facts.',
            f"Accounts: {', '.join('@' + h for h in handles)}\nPairs:\n{facts}", 380)
        if out and out.get("summary"):
            return {"summary": str(out["summary"])[:1100], "source": "ollama"}
        top = sorted(active, key=lambda p: -(p["a_to_b"] + p["b_to_a"]))[0]
        return {"summary": f"Most active pair: @{top['a']} and @{top['b']} ({top['a_to_b'] + top['b_to_a']} interactions, {top['tone']}). "
                           f"{len(active)} of {len(pairs)} pairs interact directly.", "source": "basic"}

    # ---------- public ----------
    async def build(self, req: ReportRequest) -> dict:
        handles = [h.lower() for h in req.handles]
        for p in req.pairs:  # keep the prompt small
            p.samples = p.samples[: self.per_dir * 2]
        key = hashlib.sha1(json.dumps(req.model_dump() if hasattr(req, "model_dump") else req.dict(), sort_keys=True).encode()).hexdigest()
        hit = self._cache.get(key)
        if hit and time.time() - hit[0] < self.cache_seconds:
            return {**hit[1], "cached": True}
        if self._pending >= self.max_pending:
            raise HTTPException(429, self.busy_message)
        self._pending += 1
        try:
            async with self._lock:
                pairs = await asyncio.gather(*[self._pair(p) for p in req.pairs])
                handle_rows = await asyncio.gather(*[self._handle(h, list(pairs)) for h in handles])
                overall = await self._overall(handles, list(pairs))
        finally:
            self._pending -= 1
        used_llm = any(x.get("source") == "ollama" for x in [*pairs, *handle_rows, overall])
        result = {"handles": handles, "overall": overall, "pairs": list(pairs), "per_handle": list(handle_rows),
                  "source": "ollama" if used_llm else "basic", "model": self.ollama.cfg.get("model") if used_llm else None, "cached": False}
        self._cache[key] = (time.time(), result)
        return result
