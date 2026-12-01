from typing import Optional

from pydantic import BaseModel


class OllamaRequest(BaseModel):
    text: str
    target: Optional[str] = None
    commenter: Optional[str] = None


class AnalysisOptions(BaseModel):
    handles: list[str]
    posts_limit: int = 50          # posts fetched per user
    replies_per_post: int = 100    # replies fetched under each post (cap per post, then move on)
    replies_max_posts: Optional[int] = None  # replies fetched only for N most-replied posts (None = config default)
    retweeter_limit: int = 40      # retweeters fetched per post
    top_n: int = 5                 # interactors kept per target in `graph` (UI recomputes its own)
    fetch_replies: bool = True     # who commented under target's posts
    fetch_retweeters: bool = False # who reposted target's posts
    pair_limit: Optional[int] = None  # tweets read per direction in `from:a @b` (None = config pair_search_limit)
    pair_search: bool = True       # `from:a @b` search between targets (needs 2+ handles)
    include_timeline: bool = True  # target's OWN posts: mentions / replies / reposts made by target (no extra calls)
    with_sentiment: bool = True    # false = keyword stance only (no Ollama)
    refresh: bool = False          # ignore cache, scrape again
    cache_only: bool = False       # never call X, read MongoDB only
    # set by the controller from config.json "features" (not by the client)
    sentiment_enabled: bool = True
    interactors_enabled: bool = True
