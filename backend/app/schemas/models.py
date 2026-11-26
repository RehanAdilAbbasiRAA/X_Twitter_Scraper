from typing import Optional

from pydantic import BaseModel


class OllamaRequest(BaseModel):
    text: str
    target: Optional[str] = None
    commenter: Optional[str] = None


class AnalysisOptions(BaseModel):
    handles: list[str]
    posts_limit: int = 50          # posts fetched per user
    replies_per_post: int = 20     # replies fetched under each post
    retweeter_limit: int = 40      # retweeters fetched per post
    top_n: int = 5                 # interactors kept per target (pure read of fetched data)
    fetch_replies: bool = True
    fetch_retweeters: bool = False
    pair_search: bool = True       # extra `from:a @b` search between targets
    with_sentiment: bool = True    # false = keyword stance only (no Ollama)
    refresh: bool = False          # ignore cache, scrape again
    cache_only: bool = False       # never call X, read MongoDB only
    replies_max_posts: Optional[int] = None  # None = config.json default
    # set by the controller from config.json "features" (not by the client)
    sentiment_enabled: bool = True
    interactors_enabled: bool = True
