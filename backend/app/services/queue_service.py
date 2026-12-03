"""Job queue: protects the server when several people use it at once.

  max_running jobs run at the same time (default 1: X scraping is serialized anyway),
  max_waiting jobs may wait. Beyond that a request is REFUSED with a friendly "come back in N minutes".
  Requests that need no X call at all (everything already in MongoDB) skip the queue and run instantly.

Every submitted job gets a ticket (e.g. K7P2QX). The browser polls the ticket; the user can close the page and
return with the ticket. Identical requests already queued/running share one ticket.
Tickets and results live in memory for result_ttl_seconds (the real data is in MongoDB, so a lost ticket only
costs a fast re-run).

All user-facing texts and limits live in config.json -> "queue".
"""
import asyncio
import hashlib
import json
import logging
import math
import secrets
import time
from collections import deque
from typing import Awaitable, Callable, Optional

log = logging.getLogger(__name__)
ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


class QueueBusy(Exception):
    def __init__(self, info: dict):
        super().__init__(info["message"])
        self.info = info


class Job:
    def __init__(self, ticket: str, key: str, opts, eta: float, instant: bool):
        self.ticket, self.key, self.opts, self.eta, self.instant = ticket, key, opts, eta, instant
        self.status = "queued"          # queued | running | done | failed | cancelled
        self.created = time.time()
        self.started: Optional[float] = None
        self.finished: Optional[float] = None
        self.result: Optional[dict] = None
        self.error: str = ""
        self.event = asyncio.Event()


class QueueService:
    def __init__(self, cfg: dict, runner: Callable[..., Awaitable[dict]]):
        self.cfg = cfg
        self.msg = cfg["messages"]
        self.runner = runner
        self.jobs: dict[str, Job] = {}
        self.waiting: deque[Job] = deque()
        self.running: dict[str, Job] = {}
        self._wake = asyncio.Event()
        self._tasks: list[asyncio.Task] = []

    # ---------- lifecycle ----------
    async def start(self) -> None:
        self._tasks = [asyncio.create_task(self._worker()) for _ in range(int(self.cfg["max_running"]))]

    async def stop(self) -> None:
        for t in self._tasks:
            t.cancel()

    # ---------- helpers ----------
    def _text(self, name: str, **kw) -> str:
        try:
            return self.msg[name].format(**kw)
        except (KeyError, IndexError):
            return self.msg[name]

    @staticmethod
    def _range(seconds: float) -> str:
        lo = max(1, math.ceil(seconds * 0.8 / 60))
        hi = max(lo, math.ceil(seconds * 1.3 / 60))
        return str(lo) if lo == hi else f"{lo}-{hi}"

    def _remaining(self, job: Job) -> float:
        floor = float(self.cfg["min_remaining_seconds"])
        if job.status == "running" and job.started:
            return max(job.eta - (time.time() - job.started), floor)
        return job.eta

    def _purge(self) -> None:
        ttl = float(self.cfg["result_ttl_seconds"])
        now = time.time()
        for t in [t for t, j in self.jobs.items() if j.finished and now - j.finished > ttl]:
            del self.jobs[t]

    @staticmethod
    def _key(opts) -> str:
        data = opts.model_dump() if hasattr(opts, "model_dump") else opts.dict()
        return hashlib.sha1(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()

    def summary(self) -> dict:
        eta = sum(self._remaining(j) for j in [*self.running.values(), *self.waiting])
        active = len(self.running) + len(self.waiting)
        cap = int(self.cfg["max_running"]) + int(self.cfg["max_waiting"])
        return {"running": len(self.running), "waiting": len(self.waiting), "max_waiting": int(self.cfg["max_waiting"]),
                "full": active >= cap, "eta_seconds": round(eta), "eta_minutes": self._range(eta) if eta else "0"}

    def _busy_info(self) -> dict:
        s = self.summary()
        s["message"] = self._text("busy", running=s["running"], waiting=s["waiting"], eta=s["eta_minutes"])
        s["status"] = "busy"
        return s

    # ---------- submit / read / cancel ----------
    async def submit(self, opts, eta_seconds: float, instant: bool) -> Job:
        self._purge()
        key = self._key(opts)
        for j in self.jobs.values():  # same request already waiting / running: share it
            if j.key == key and j.status in ("queued", "running"):
                return j
        if instant:
            job = Job(self._ticket(), key, opts, eta_seconds, True)
            job.status = "running"          # never waits in line, so it must not look "queued"
            job.started = time.time()
            self.jobs[job.ticket] = job
            asyncio.create_task(self._run(job, counted=False))
            return job
        if len(self.running) + len(self.waiting) >= int(self.cfg["max_running"]) + int(self.cfg["max_waiting"]):
            raise QueueBusy(self._busy_info())
        job = Job(self._ticket(), key, opts, eta_seconds, False)
        self.jobs[job.ticket] = job
        self.waiting.append(job)
        self._wake.set()
        log.info("[QUEUE] %s queued (waiting=%s running=%s eta=%ss)", job.ticket, len(self.waiting), len(self.running),
                 round(eta_seconds))
        return job

    def _ticket(self) -> str:
        while True:
            t = "".join(secrets.choice(ALPHABET) for _ in range(6))
            if t not in self.jobs:
                return t

    def get(self, ticket: str) -> Optional[Job]:
        self._purge()
        return self.jobs.get(ticket.strip().upper())

    def cancel(self, ticket: str) -> Optional[Job]:
        job = self.get(ticket)
        if job and job.status == "queued" and job in self.waiting:
            self.waiting.remove(job)
            job.status = "cancelled"
            job.finished = time.time()
            job.event.set()
        return job

    def not_found(self, ticket: str) -> str:
        return self._text("not_found", ticket=ticket.strip().upper(), ttl_min=round(float(self.cfg["result_ttl_seconds"]) / 60))

    # ---------- what the browser sees ----------
    def public(self, job: Job) -> dict:
        out = {"ticket": job.ticket, "status": job.status, "eta_seconds": round(self._remaining(job)),
               "elapsed_seconds": round(time.time() - job.started) if job.started else 0,
               "position": 0, "ahead": 0, "behind": 0, "start_in_seconds": 0}
        if job.status == "queued":
            idx = self.waiting.index(job) if job in self.waiting else 0  # safety: never crash on a job not in line
            ahead_running = sum(self._remaining(j) for j in self.running.values())
            ahead_waiting = sum(j.eta for j in list(self.waiting)[:idx])
            start_in = ahead_running + ahead_waiting
            behind = len(self.waiting) - idx - 1
            out.update(position=idx + 1, ahead=idx, behind=behind, start_in_seconds=round(start_in),
                       eta_seconds=round(start_in + job.eta))
            parts = [self._text("queued", ticket=job.ticket),
                     self._text("ahead_next") if idx == 0 else
                     self._text("ahead_one") if idx == 1 else self._text("ahead_many", n=idx),
                     self._text("start_in", eta=self._range(start_in)) if start_in > 60 else ""]
            if behind:
                parts.append(self._text("behind_one") if behind == 1 else self._text("behind_many", n=behind))
            out["message"] = " ".join(p for p in parts if p)
        elif job.status == "running":
            left = self._remaining(job)
            out["message"] = (self._text("instant") if job.instant else
                              self._text("running", eta=self._range(left)) if left > 60 else self._text("running_soon"))
        elif job.status == "done":
            out["message"] = self._text("done")
        elif job.status == "cancelled":
            out["message"] = self._text("cancelled")
        else:
            out["message"] = self._text("failed", reason=job.error)
        return out

    # ---------- worker ----------
    async def _worker(self) -> None:
        while True:
            if not self.waiting:
                self._wake.clear()
                await self._wake.wait()
                continue
            job = self.waiting.popleft()
            if job.status == "cancelled":
                continue
            await self._run(job, counted=True)

    async def _run(self, job: Job, counted: bool) -> None:
        job.status = "running"
        job.started = time.time()
        if counted:
            self.running[job.ticket] = job
        try:
            job.result = await self.runner(job.opts)
            job.status = "done"
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # noqa: BLE001
            log.exception("[QUEUE] %s failed", job.ticket)
            job.status = "failed"
            job.error = self.friendly_error(exc)
        finally:
            job.finished = time.time()
            self.running.pop(job.ticket, None)
            job.event.set()

    def friendly_error(self, exc: Exception) -> str:
        e = str(getattr(exc, "detail", exc)).lower()
        if "rate limit" in e or "429" in e:
            return self.msg["rate_limit"]
        if "no accounts" in e or "no account" in e:
            return self.msg["no_accounts"]
        return str(getattr(exc, "detail", exc))[:300]
