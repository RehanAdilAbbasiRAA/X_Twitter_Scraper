from fastapi import APIRouter, Depends

from app.controllers.analysis_controller import AnalysisController, get_analysis_controller

router = APIRouter(prefix="/api/v1", tags=["profiles"])


@router.get("/profile/{username}", summary="Profile (bio, followers, ...) - cached")
async def profile(username: str, refresh: bool = False,
                  ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.profile(username, refresh)
