"""Queue endpoints. POST /jobs -> ticket. GET /jobs/{ticket} -> position / ETA. GET /jobs/{ticket}/result -> data."""
from fastapi import APIRouter, Depends

from app.controllers.jobs_controller import JobsController, get_jobs_controller
from app.routers.analysis import analysis_options
from app.schemas.models import AnalysisOptions

router = APIRouter(prefix="/api/v1", tags=["queue"])


@router.post("/jobs", summary="Submit a search. Returns a queue ticket (429 + message when the queue is full)")
async def submit(opts: AnalysisOptions = Depends(analysis_options), ctl: JobsController = Depends(get_jobs_controller)):
    return await ctl.submit(opts)


@router.get("/jobs/{ticket}", summary="Queue position, ETA and a plain-English message")
async def status(ticket: str, ctl: JobsController = Depends(get_jobs_controller)):
    return ctl.status(ticket)


@router.get("/jobs/{ticket}/result", summary="Finished result (same payload as /analyze)")
async def result(ticket: str, ctl: JobsController = Depends(get_jobs_controller)):
    return ctl.result(ticket)


@router.delete("/jobs/{ticket}", summary="Leave the queue (only while waiting)")
async def cancel(ticket: str, ctl: JobsController = Depends(get_jobs_controller)):
    return ctl.cancel(ticket)


@router.get("/queue", summary="How busy is the server")
async def queue_summary(ctl: JobsController = Depends(get_jobs_controller)):
    return ctl.summary()
