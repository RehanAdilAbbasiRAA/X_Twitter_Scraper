from fastapi import APIRouter, Depends

from app.controllers.report_controller import ReportController, get_report_controller
from app.services.report_service import ReportRequest

router = APIRouter(prefix="/api/v1", tags=["report"])


@router.post("/report", summary="AI summary of how the chosen handles relate (uses collected data, no X requests)")
async def report(req: ReportRequest, ctl: ReportController = Depends(get_report_controller)):
    return await ctl.build(req)
