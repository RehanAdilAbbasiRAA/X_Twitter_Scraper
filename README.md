# X Interaction Graph

FastAPI backend (twscrape + local Ollama, cached in MongoDB) + React frontend (Vite).

```
backend/                      frontend/src/
  server.py   entry             App.jsx            route registry
  config.json (auto-created)    pages/InteractionGraphPage/   page + CSS
  accounts.json (yours)         components/<Name>/            component + CSS
  app/                          hooks/    useAnalysis, useOllamaInspector, useLogFilters, useAppConfig
    main.py     wiring          api/      client, analysisApi, systemApi
    routers/    URL -> controller   utils/ constants, graph, drawGraph, stats
    controllers/ HTTP logic     styles/global.css
    services/   scraper, ollama, cache (MongoDB), analysis
    schemas/ utils/ db.py config.py
```

## Run

```bash
# backend
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp accounts.json.example accounts.json                 # add your X account(s)
python server.py                                       # http://127.0.0.1:8001/docs

# frontend (second terminal)
cd frontend
npm install
npm run dev                                            # http://localhost:5173 (proxies /api -> :8001)
```
Production: `npm run build` in `frontend/`; backend then serves `frontend/dist` at `/`.

Needs: MongoDB (`mongodb://localhost:27017`, override with `MONGO_URI` / `MONGO_DB` env or `config.json`),
Ollama (optional, keyword fallback if off).

## API (`/api/v1`)

| Method | Path | Note |
|---|---|---|
| GET | `/analyze?handles=a,b&limit=50&replies_per_post=20&top_n=5&fetch_replies=true&fetch_retweeters=false&pair_search=true&with_sentiment=true&refresh=false&cache_only=false` | full graph payload |
| GET | `/plan?...same params` | estimated X calls, spends nothing |
| GET | `/profile/{username}?refresh=false` | bio, followers, following, posts, location, joined (cached) |
| POST | `/ollama/analyze` | `{text, target, commenter}` |
| GET | `/config`, `/health`, `/usage`, `/avatar?url=` | system |
| GET / DELETE | `/cache`, `/cache/{username}` | what Mongo holds / delete |

`/analyze` response: `targets, profiles, interactions[], stats{total,replies,mentions,retweets,hostile,friendly,neutral},
graph{nodes, edges, top_interactors, common_interactors}, avatars, topics, cache{live_calls,cached_calls,warnings}`.

## MongoDB collections

`profiles, posts, replies, retweeters, queries, sentiments, fetch_state, usage`.
Same limits again = 0 X calls. Higher limit = refetch + replace (twscrape has no cursor resume).
`cache_only=true` never calls X. Failed calls are never cached. Quotes are not collected (twscrape has no endpoint).

## Feature switches (backend/config.json)

`"features": { "replies": true, "retweeters": true, "pair_search": true, "sentiment": true,
"ollama_inspector": true, "interactors": true, "stats_cards": true, "interaction_logs": true }`

`false` = not fetched, not stored, endpoint off, box hidden in the UI. Restart backend after editing.
Missing keys default to `true`. See `config.example.json`. Speed: `scrape.replies_max_posts` (default 10) =
replies fetched only for the N most-replied posts.
