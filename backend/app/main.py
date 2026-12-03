import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.controllers.analysis_controller import AnalysisController
from app.controllers.system_controller import SystemController
from app.db import Mongo, Usage, safe_uri
from app.routers import analysis, cache as cache_routes, inspector, jobs, profiles, report, system
from app.services.analysis_service import AnalysisService
from app.services.cache_service import CacheService
from app.services.ollama_service import OllamaService
from app.controllers.jobs_controller import JobsController
from app.controllers.report_controller import ReportController
from app.services.queue_service import QueueService
from app.services.report_service import ReportService
from app.services.scraper_service import ScraperService

FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    log = logging.getLogger("app")

    mongo = Mongo(s.mongo_uri, s.mongo_db)
    await mongo.init()
    cache = CacheService(mongo, s.cache)
    usage = Usage(mongo)

    scraper = ScraperService(s, usage)
    await scraper.start()

    ollama = OllamaService(s)
    await ollama.resolve_model()

    analysis_service = AnalysisService(scraper, ollama, cache)
    app.state.analysis_controller = AnalysisController(s, analysis_service, scraper, ollama, cache)
    jobs_controller = JobsController(app.state.analysis_controller, None, float(s.queue["stance_buffer_seconds"]))
    queue = QueueService(s.queue, jobs_controller.run_analysis)
    jobs_controller.queue = queue
    app.state.jobs_controller = jobs_controller
    await queue.start()
    app.state.report_controller = ReportController(s, ReportService(ollama, getattr(s, 'report', None)))
    app.state.system_controller = SystemController(s, scraper, ollama, cache, usage)

    log.info("ready | mongo=%s (%s) | ollama=%s @ %s",
            safe_uri(s.mongo_uri), "on" if mongo.enabled else "OFF",
            ollama.model, s.ollama["host"])
    yield
    await queue.stop()
    await scraper.stop()
    await mongo.close()


settings = get_settings()
app = FastAPI(
    title="X Interaction Graph API",
    description="twscrape + local Ollama, cached in MongoDB. Backend only; UI is the React app in /frontend.",
    version="3.2.0",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(system.router)


@app.get("/health", include_in_schema=False)
async def health_alias():
    return {"status": "ok"}


app.include_router(analysis.router)
app.include_router(jobs.router)
app.include_router(report.router)
app.include_router(profiles.router)
app.include_router(cache_routes.router)
app.include_router(inspector.router)

# optional: `npm run build` in frontend/ -> UI served from the same origin
if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="ui")
