from fastapi import APIRouter, Depends

from app.controllers.analysis_controller import AnalysisController, get_analysis_controller
from app.schemas.models import OllamaRequest

router = APIRouter(prefix="/api/v1/ollama", tags=["inspector"])


@router.post("/analyze", summary="Analyze one post with local Ollama")
async def ollama_analyze(body: OllamaRequest, ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.ollama_analyze(body)
