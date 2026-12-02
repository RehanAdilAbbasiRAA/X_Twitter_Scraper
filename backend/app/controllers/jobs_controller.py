from fastapi import HTTPException, Request

from app.controllers.analysis_controller import AnalysisController
from app.schemas.models import AnalysisOptions
from app.services.queue_service import QueueBusy, QueueService


class JobsController:
    def __init__(self, analysis_ctl: AnalysisController, queue: QueueService, stance_buffer: float):
        self.ctl = analysis_ctl
        self.queue = queue
        self.buffer = stance_buffer

    async def run_analysis(self, opts: AnalysisOptions) -> dict:
        """What a queue worker executes (opts are already validated)."""
        result = await self.ctl.analysis.analyze(opts)
        result["features"] = self.ctl.s.features
        return result

    async def submit(self, opts: AnalysisOptions) -> dict:
        opts = self.ctl._prepare(opts)
        if not opts.cache_only and not await self.ctl.scraper.account_count():
            raise HTTPException(503, self.queue.msg["no_accounts"])
        plan = await self.ctl.analysis.plan(opts)
        instant = plan["estimated_calls"] == 0
        eta = plan["estimated_seconds"] + (0 if instant else self.buffer)
        try:
            job = await self.queue.submit(opts, eta, instant)
        except QueueBusy as busy:
            raise HTTPException(429, busy.info)
        return self.queue.public(job)

    def status(self, ticket: str) -> dict:
        job = self.queue.get(ticket)
        if not job:
            raise HTTPException(404, self.queue.not_found(ticket))
        return self.queue.public(job)

    def result(self, ticket: str) -> dict:
        job = self.queue.get(ticket)
        if not job:
            raise HTTPException(404, self.queue.not_found(ticket))
        if job.status != "done":
            raise HTTPException(409, self.queue.public(job)["message"])
        return job.result

    def cancel(self, ticket: str) -> dict:
        job = self.queue.cancel(ticket)
        if not job:
            raise HTTPException(404, self.queue.not_found(ticket))
        return self.queue.public(job)

    def summary(self) -> dict:
        return self.queue.summary()

    async def analyze_and_wait(self, opts: AnalysisOptions) -> dict:
        """Classic GET /analyze: goes through the SAME queue, then waits for the result."""
        info = await self.submit(opts)
        job = self.queue.get(info["ticket"])
        await job.event.wait()
        if job.status != "done":
            raise HTTPException(500, self.queue.public(job)["message"])
        return job.result


def get_jobs_controller(request: Request) -> JobsController:
    return request.app.state.jobs_controller
