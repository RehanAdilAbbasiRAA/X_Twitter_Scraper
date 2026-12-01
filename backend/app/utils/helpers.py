import re
from collections import Counter
from datetime import datetime, timezone
from urllib.parse import quote

HOSTILE_WORDS = ("choor", "daku", "corrupt", "zulm", "traitor", "scam", "jail", "liar")
FRIENDLY_WORDS = ("great", "thanks", "support", "zindabad", "respect", "salute")


def deep_merge(base: dict, override: dict) -> dict:
    out = dict(base)
    for key, value in (override or {}).items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key] = deep_merge(out[key], value)
        else:
            out[key] = value
    return out


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def normalize_handle(handle: str) -> str:
    return handle.strip().lower().replace("@", "")


def parse_handles(raw: str) -> list[str]:
    """'A, @b ,a' -> ['a', 'b'] (lowercase, deduped, order kept)."""
    seen, out = set(), []
    for part in raw.split(","):
        h = normalize_handle(part)
        if h and h not in seen:
            seen.add(h)
            out.append(h)
    return out


def keyword_fallback_sentiment(text: str) -> str:
    lower = text.lower()
    if any(w in lower for w in HOSTILE_WORDS):
        return "Hostile"
    if any(w in lower for w in FRIENDLY_WORDS):
        return "Friendly"
    return "Neutral"


def avatar_proxy_url(raw: str, seed: str = "x") -> str:
    if not raw:
        return f"https://api.dicebear.com/7.x/avataaars/svg?seed={seed}"
    if "_normal" in raw:
        raw = raw.replace("_normal", "_400x400")
    return f"/api/v1/avatar?url={quote(raw, safe='')}"


def _avatar_raw(user) -> str:
    return getattr(user, "profileImageUrl", "") or getattr(user, "profile_image_url", "") or ""


def user_to_dict(user) -> dict:
    """twscrape User -> plain dict (stored in `profiles`)."""
    return {
        "username": user.username.lower(),
        "handle": user.username,
        "id": str(user.id),
        "name": getattr(user, "displayname", "") or user.username,
        "bio": getattr(user, "rawDescription", "") or "",
        "followers": int(getattr(user, "followersCount", 0) or 0),
        "following": int(getattr(user, "friendsCount", 0) or 0),
        "posts_count": int(getattr(user, "statusesCount", 0) or 0),
        "location": getattr(user, "location", "") or "",
        "joined": str(getattr(user, "created", "") or ""),
        "avatar": _avatar_raw(user),
        "verified": bool(getattr(user, "verified", False) or getattr(user, "blue", False)),
        "url": f"https://x.com/{user.username}",
    }


def tweet_to_dict(tweet) -> dict:
    """twscrape Tweet -> plain dict (stored in posts / replies / queries)."""
    user = tweet.user
    reply_to = getattr(tweet, "inReplyToUser", None)
    rt = getattr(tweet, "retweetedTweet", None)
    return {
        "id": str(tweet.id),
        "user_id": str(user.id),
        "date": str(tweet.date),
        "sender": user.username.lower(),
        "name": getattr(user, "displayname", "") or user.username,
        "avatar": _avatar_raw(user),
        "text": tweet.rawContent,
        "reply_to": reply_to.username.lower() if reply_to else None,
        "reply_to_id": str(tweet.inReplyToTweetId) if getattr(tweet, "inReplyToTweetId", None) else None,
        "mentions": [m.username.lower() for m in (getattr(tweet, "mentionedUsers", None) or [])],
        "is_retweet": bool(rt),
        "rt_author": rt.user.username.lower() if rt else None,
        "reply_count": int(getattr(tweet, "replyCount", 0) or 0),
        "retweet_count": int(getattr(tweet, "retweetCount", 0) or 0),
        "like_count": int(getattr(tweet, "likeCount", 0) or 0),
        "url": f"https://twitter.com/{user.username}/status/{tweet.id}",
    }


def classify_interaction(tweet: dict, recipient: str) -> str:
    """For `from:a @b` search hits."""
    if tweet.get("reply_to") == recipient:
        return "Direct Reply"
    if "RT @" in tweet["text"]:
        return "Retweet"
    return "Mention"


def extract_topics(texts: list[str], handles: list[str]) -> dict:
    blob = " ".join(texts)
    hashtags = Counter(re.findall(r"#\w+", blob)).most_common(5)
    mentions = Counter(
        m.lower() for m in re.findall(r"@\w+", blob) if m.lower().replace("@", "") not in handles
    ).most_common(5)
    return {"hashtags": hashtags, "mentions": mentions}
