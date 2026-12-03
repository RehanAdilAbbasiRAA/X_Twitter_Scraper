"""Settings. ONE source: backend/config.json (env MONGO_URI / MONGO_DB may override Mongo).

No defaults live in code. A missing key = clear startup error naming the key.

cache (seconds, 0 = never expires). Nothing is ever deleted when a TTL passes:
  ttl_seconds          posts: how often to ask X "any NEW posts?" (cheap top-up)
  profile_ttl_seconds  profile re-scrape (old profile kept if X fails)
  replies_ttl_seconds  replies / retweeters under a post: re-scrape, NEW ones are merged in, old kept
  query_ttl_seconds    `from:a @b` pair search: same merge rule
"""
import json
import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent  # backend/
CONFIG_PATH = BASE_DIR / "config.json"
ACCOUNTS_PATH = BASE_DIR / "accounts.json"

REQUIRED = {
    "cors_origins": None,
    "scrape": ["request_delay_min", "request_delay_max", "max_retries", "rate_limit_cooldown_sec",
               "default_limit", "max_limit", "max_replies_per_post", "max_top_n",
               "max_users_per_request", "topup_posts", "est_base_seconds", "est_page_seconds", "est_page_size"],
    "queue": ["max_running", "max_waiting", "result_ttl_seconds", "poll_seconds", "stance_buffer_seconds",
              "min_remaining_seconds", "messages"],
    "features": ["replies", "retweeters", "pair_search", "sentiment", "ollama_inspector", "interactors",
                 "stats_cards", "interaction_logs"],
    "ollama": ["enabled", "host", "model", "max_parallel", "timeout_sec", "keep_alive"],
    "mongo": ["uri", "db"],
    "cache": ["ttl_seconds", "profile_ttl_seconds", "replies_ttl_seconds", "query_ttl_seconds"],
}


QUEUE_MESSAGES = ["busy", "queued", "ahead_next", "ahead_one", "ahead_many", "behind_one", "behind_many", "start_in",
                  "running", "running_soon", "instant", "done", "cancelled", "failed", "not_found", "rate_limit",
                  "no_accounts"]


@dataclass
class Settings:
    cors_origins: list
    scrape: dict
    features: dict
    ollama: dict
    mongo_uri: str
    mongo_db: str
    cache: dict
    queue: dict
    accounts_path: Path
    report: dict | None = None  # optional block, see report_service.py

    @property
    def cache_ttl(self) -> int:  # legacy name
        return int(self.cache["ttl_seconds"])


def _validate(raw: dict) -> None:
    missing = []
    for section, keys in REQUIRED.items():
        if section not in raw:
            missing.append(section)
            continue
        missing += [f"{section}.{k}" for k in (keys or []) if k not in raw[section]]
    msgs = raw.get("queue", {}).get("messages", {})
    missing += [f"queue.messages.{k}" for k in QUEUE_MESSAGES if k not in msgs]
    if missing:
        raise KeyError(f"config.json is missing: {', '.join(missing)}")


@lru_cache
def get_settings() -> Settings:
    if not CONFIG_PATH.exists():
        raise FileNotFoundError(f"{CONFIG_PATH} not found.")
    raw = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    _validate(raw)
    return Settings(
        cors_origins=raw["cors_origins"],
        scrape=raw["scrape"],
        features=raw["features"],
        ollama=raw["ollama"],
        mongo_uri=os.getenv("MONGO_URI", raw["mongo"]["uri"]),
        mongo_db=os.getenv("MONGO_DB", raw["mongo"]["db"]),
        cache=raw["cache"],
        queue=raw["queue"],
        accounts_path=ACCOUNTS_PATH,
        report=raw.get("report"),
    )
