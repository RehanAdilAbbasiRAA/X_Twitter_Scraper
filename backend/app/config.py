"""Settings. Source: config.json (auto-created) + env overrides (MONGO_URI, MONGO_DB)."""
import json
import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from app.utils.helpers import deep_merge

BASE_DIR = Path(__file__).resolve().parent.parent  # backend/
CONFIG_PATH = BASE_DIR / "config.json"
ACCOUNTS_PATH = BASE_DIR / "accounts.json"

DEFAULT_CONFIG = {
    "server": {"host": "0.0.0.0", "port": 8001},
    "cors_origins": ["http://localhost:5173", "http://127.0.0.1:5173"],
    "scrape": {
        "db_file": "data/twscrape.db",
        "request_delay_min": 1.2,
        "request_delay_max": 2.8,
        "max_retries": 3,
        "rate_limit_cooldown_sec": 15,
        "default_limit": 100,
        "max_limit": 1000,
        "max_replies_per_post": 200,
        "max_top_n": 50,
        "max_users_per_request": 10,
        "replies_max_posts": 10,  # fetch replies only for the N most-replied posts (big speed win)
    },
    # true/false switches. false = not fetched, not stored, hidden in UI.
    "features": {
        "replies": True,
        "retweeters": True,
        "pair_search": True,
        "sentiment": True,
        "ollama_inspector": True,
        "interactors": True,
        "stats_cards": True,
        "interaction_logs": True,
    },
    "ollama": {
        "enabled": True,
        "host": "http://localhost:11434",
        "model": "llama3.2",
        "max_parallel": 3,
        "timeout_sec": 300,
        "keep_alive": "30m",
    },
    "mongo": {"uri": "mongodb://localhost:27017", "db": "x_interaction_graph"},
    "cache": {"ttl_seconds": 86400},  # 0 = never expire
}


@dataclass
class Settings:
    host: str
    port: int
    cors_origins: list
    scrape: dict
    features: dict
    ollama: dict
    mongo_uri: str
    mongo_db: str
    cache_ttl: int
    db_path: Path
    accounts_path: Path


def _load_raw() -> dict:
    if not CONFIG_PATH.exists():
        CONFIG_PATH.write_text(json.dumps(DEFAULT_CONFIG, indent=2), encoding="utf-8")
        print(f"[CONFIG] Created default {CONFIG_PATH.name}")
        return deep_merge(DEFAULT_CONFIG, {})
    try:
        return deep_merge(DEFAULT_CONFIG, json.loads(CONFIG_PATH.read_text(encoding="utf-8")))
    except Exception as e:  # noqa: BLE001
        print(f"[CONFIG WARNING] {CONFIG_PATH.name} invalid ({e}). Using defaults.")
        return deep_merge(DEFAULT_CONFIG, {})


@lru_cache
def get_settings() -> Settings:
    raw = _load_raw()
    db_path = Path(raw["scrape"]["db_file"])
    if not db_path.is_absolute():
        db_path = BASE_DIR / db_path
    db_path.parent.mkdir(parents=True, exist_ok=True)
    return Settings(
        host=raw["server"]["host"],
        port=int(raw["server"]["port"]),
        cors_origins=raw["cors_origins"],
        scrape=raw["scrape"],
        features=raw["features"],
        ollama=raw["ollama"],
        mongo_uri=os.getenv("MONGO_URI", raw["mongo"]["uri"]),
        mongo_db=os.getenv("MONGO_DB", raw["mongo"]["db"]),
        cache_ttl=int(raw["cache"]["ttl_seconds"]),
        db_path=db_path,
        accounts_path=ACCOUNTS_PATH,
    )
