from fastapi import APIRouter, Depends

from app.controllers.system_controller import SystemController, get_system_controller

router = APIRouter(prefix="/api/v1", tags=["system"])


@router.get("/config", summary="Non-secret settings for the UI")
async def public_config(ctl: SystemController = Depends(get_system_controller)):
    return ctl.public_config()


@router.get("/health", summary="Status + account pool + mongo")
async def health(ctl: SystemController = Depends(get_system_controller)):
    return await ctl.health()


@router.get("/avatar", summary="Proxy X profile images (twimg.com only)")
async def avatar(url: str, ctl: SystemController = Depends(get_system_controller)):
    return await ctl.avatar(url)


@router.get("/usage", summary="X requests made today (UTC)")
async def usage(ctl: SystemController = Depends(get_system_controller)):
    return await ctl.usage_today()
