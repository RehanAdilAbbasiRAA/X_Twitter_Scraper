"""Pure functions: interaction rows -> graph (nodes, directed edges, top/common interactors)."""
from collections import Counter, defaultdict

from app.utils.helpers import avatar_proxy_url

TYPE_KEY = {"Direct Reply": "replies", "Mention": "mentions", "Retweet": "retweets"}
MAX_COMMON = 15


def _new_counts() -> dict:
    return {"total": 0, "replies": 0, "mentions": 0, "retweets": 0, "hostile": 0, "friendly": 0, "neutral": 0}


def _bump(counts: dict, row: dict) -> None:
    counts["total"] += 1
    counts[TYPE_KEY.get(row["type"], "mentions")] += 1
    counts[row["sentiment"].lower()] += 1


def _dominant(c: dict) -> str:
    if c["hostile"] > c["friendly"]:
        return "hostile"
    if c["friendly"] > c["hostile"]:
        return "friendly"
    return "neutral"


def summarize(rows: list[dict]) -> dict:
    """Totals used by the stat cards / sentiment filters."""
    types = Counter(r["type"] for r in rows)
    sent = Counter(r["sentiment"] for r in rows)
    return {
        "total": len(rows),
        "replies": types.get("Direct Reply", 0),
        "mentions": types.get("Mention", 0),
        "retweets": types.get("Retweet", 0),
        "hostile": sent.get("Hostile", 0),
        "friendly": sent.get("Friendly", 0),
        "neutral": sent.get("Neutral", 0),
    }


def build_graph(rows: list[dict], targets: list[str], profiles: dict, users: dict, top_n: int) -> dict:
    tset = set(targets)

    # directed edges + per-target interactor counters
    edges: dict[tuple[str, str], dict] = {}
    inter: dict[str, dict[str, dict]] = {t: defaultdict(_new_counts) for t in targets}
    for r in rows:
        s, rc = r["sender"], r["recipient"]
        if s == rc:
            continue
        _bump(edges.setdefault((s, rc), _new_counts()), r)
        for t in targets:
            other = rc if s == t else s if rc == t else None
            if other and other not in tset:
                _bump(inter[t][other], r)

    def entry(username: str, counts: dict) -> dict:
        u = users.get(username, {})
        return {"username": username, "name": u.get("name") or username,
                "avatar": avatar_proxy_url(u.get("avatar", ""), username), **counts}

    top = {t: [entry(u, c) for u, c in sorted(inter[t].items(), key=lambda kv: -kv[1]["total"])[:top_n]]
           for t in targets}

    # common = non-target talking with 2+ targets
    common_counts: dict[str, dict] = {}
    if len(targets) >= 2:
        for t in targets:
            for u, c in inter[t].items():
                agg = common_counts.setdefault(u, {**_new_counts(), "targets": []})
                for k in ("total", "replies", "mentions", "retweets", "hostile", "friendly", "neutral"):
                    agg[k] += c[k]
                agg["targets"].append(t)
        common_counts = {u: c for u, c in common_counts.items() if len(c["targets"]) >= 2}
    common = [{**entry(u, c), "targets": c["targets"]}
              for u, c in sorted(common_counts.items(), key=lambda kv: -kv[1]["total"])[:MAX_COMMON]]
    common_set = {c["username"] for c in common}

    # nodes
    node_ids = list(targets)
    for t in targets:
        node_ids += [e["username"] for e in top[t]]
    node_ids += [c["username"] for c in common]
    node_ids = list(dict.fromkeys(node_ids))

    totals = Counter()
    for (s, rc), c in edges.items():
        totals[s] += c["total"]
        totals[rc] += c["total"]

    nodes = []
    for u in node_ids:
        info = users.get(u, {})
        prof = profiles.get(u)
        nodes.append({
            "id": u,
            "username": u,
            "name": (prof or {}).get("name") or info.get("name") or u,
            "avatar": avatar_proxy_url((prof or {}).get("avatar") or info.get("avatar", ""), u),
            "kind": "target" if u in tset else "interactor",
            "common": u in common_set,
            "total": totals.get(u, 0),
            "profile": prof,  # full profile for targets, None for interactors (use /profile/{username})
        })

    ids = set(node_ids)
    edge_list = [{"source": s, "target": rc, **c, "dominant": _dominant(c)}
                 for (s, rc), c in edges.items() if s in ids and rc in ids]
    edge_list.sort(key=lambda e: -e["total"])

    return {"nodes": nodes, "edges": edge_list, "top_interactors": top, "common_interactors": common}
