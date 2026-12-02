"""/analyze + /plan. Shared query params live in `analysis_options`."""
from typing import Optional

from fastapi import APIRouter, Depends, Query

from app.controllers.analysis_controller import AnalysisController, get_analysis_controller
from app.controllers.jobs_controller import JobsController, get_jobs_controller
from app.schemas.models import AnalysisOptions
from app.utils.helpers import parse_handles

router = APIRouter(prefix="/api/v1", tags=["analysis"])


def analysis_options(
    handles: str = Query(..., description="comma-separated handles"),
    limit: int = Query(50, description="posts per user"),
    replies_per_post: int = Query(100, description="max replies read under ONE post, then move to next post"),
    replies_max_posts: Optional[int] = Query(None, description="replies fetched only for N most-replied posts"),
    retweeter_limit: int = 40,
    top_n: int = Query(5, description="interactors kept per target in `graph`"),
    fetch_replies: bool = True,
    fetch_retweeters: bool = False,
    pair_search: bool = True,
    pair_limit: Optional[int] = Query(None, description="tweets read per direction in the A<->B search"),
    include_timeline: bool = Query(True, description="target's own mentions/replies/reposts (no extra calls)"),
    with_sentiment: bool = True,
    refresh: bool = Query(False, description="ignore cache, scrape again"),
    cache_only: bool = Query(False, description="never call X, read MongoDB only"),
    discover_mode: bool = Query(False, description="legacy, ignored"),
) -> AnalysisOptions:
    return AnalysisOptions(
        handles=parse_handles(handles), posts_limit=limit, replies_per_post=replies_per_post,
        replies_max_posts=replies_max_posts, retweeter_limit=retweeter_limit, top_n=top_n,
        fetch_replies=fetch_replies, fetch_retweeters=fetch_retweeters, pair_search=pair_search, pair_limit=pair_limit,
        include_timeline=include_timeline, with_sentiment=with_sentiment, refresh=refresh,
        cache_only=cache_only,
    )


@router.get("/analyze", summary="Interaction graph. Goes through the queue and waits (UI uses POST /jobs instead)")
async def analyze(opts: AnalysisOptions = Depends(analysis_options),
                  jobs: JobsController = Depends(get_jobs_controller)):
    return await jobs.analyze_and_wait(opts)


@router.get("/plan", summary="Estimate X calls for a request (spends nothing)")
async def plan(opts: AnalysisOptions = Depends(analysis_options),
               ctl: AnalysisController = Depends(get_analysis_controller)):
    return await ctl.plan(opts)
