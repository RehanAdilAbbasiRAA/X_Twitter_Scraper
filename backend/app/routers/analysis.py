from typing import Optional

from fastapi import APIRouter, Depends, Query

from app.controllers.analysis_controller import AnalysisController, get_analysis_controller
from app.schemas.models import AnalysisOptions, OllamaRequest
from app.utils.helpers import parse_handles

router = APIRouter(prefix="/api/v1", tags=["analysis"])


def analysis_options(
    handles: str = Query(..., description="comma-separated handles"),
    limit: int = Query(50, description="posts per user"),
    replies_per_post: int = 20,
    retweeter_limit: int = 40,
    top_n: int = Query(5, description="interactors kept per target"),
    fetch_replies: bool = True,
    fetch_retweeters: bool = False,
    pair_search: bool = True,
    with_sentiment: bool = True,
    refresh: bool = Query(False, description="ignore cache, scrape again"),
    cache_only: bool = Query(False, description="never call X, read MongoDB only"),
    replies_max_posts: Optional[int] = Query(None, description="replies fetched only for N most-replied posts"),
    discover_mode: bool = Query(False, description="legacy, ignored: top interactors are always computed"),
) -> AnalysisOptions:
    return AnalysisOptions(
        handles=parse_handles(handles), posts_limit=limit, replies_per_post=replies_per_post,
        retweeter_limit=retweeter_limit, top_n=top_n, fetch_replies=fetch_replies,
        fetch_retweeters=fetch_retweeters, pair_search=pair_search, with_sentiment=with_sentiment,
        refresh=refresh, cache_only=cache_only, replies_max_posts=replies_max_posts,
    )


@router.get("/analyze", summary="Interaction graph (MongoDB cache first, then scrape)")
async def analyze(opts: AnalysisOptions = Depends(analysis_options),
                  ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.analyze(opts)


@router.get("/plan", summary="Estimate X calls for a request (spends nothing)")
async def plan(opts: AnalysisOptions = Depends(analysis_options),
               ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.plan(opts)


@router.get("/profile/{username}", summary="Profile (bio, followers, ...) - cached")
async def profile(username: str, refresh: bool = False,
                  ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.profile(username, refresh)


@router.post("/ollama/analyze", summary="Analyze one post with local Ollama")
async def ollama_analyze(body: OllamaRequest, ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.ollama_analyze(body)


@router.get("/cache", summary="What MongoDB holds per user")
async def cache_list(ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.cache_list()


@router.delete("/cache", summary="Clear whole cache")
async def cache_clear(ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.cache_clear()


@router.delete("/cache/{username}", summary="Delete one user's cache")
async def cache_delete_user(username: str, ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.cache_delete_user(username)
