from fastapi import APIRouter, Depends

from app.controllers.analysis_controller import AnalysisController, get_analysis_controller

router = APIRouter(prefix="/api/v1/cache", tags=["cache"])


@router.get("", summary="What MongoDB holds per user")
async def cache_list(ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.cache_list()


@router.delete("", summary="Clear whole cache")
async def cache_clear(ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.cache_clear()


@router.delete("/{username}", summary="Delete one user's cache")
async def cache_delete_user(username: str, ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.cache_delete_user(username)
