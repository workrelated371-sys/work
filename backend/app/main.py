import os
import logging
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from backend.app.core.config import settings
from backend.app.core.database import db_manager
from backend.app.services.dataset_service import dataset_service
from backend.app.api.projects import router as projects_router
from backend.app.api.models import router as models_router
from backend.app.api.evaluations import router as evaluations_router
from backend.app.api.datasets import router as datasets_router
from backend.app.api.dashboard import router as dashboard_router
from backend.app.api.settings import router as settings_router
from backend.app.api.prompts import router as prompts_router
from backend.app.api.prompt_evaluations import router as prompt_evaluations_router
from backend.app.api.guardrails import router as guardrails_router
from backend.app.api.optimizations import router as optimizations_router
from backend.app.api.orchestrator import router as orchestrator_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger("evalhub")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Connect and seed DB
    logger.info("Initializing EvalHub application...")
    db_manager.connect()
    dataset_service.load_bundled_benchmarks()
    yield
    # Shutdown
    logger.info("Shutting down EvalHub application...")


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Evaluation, Regression Testing, and Guardrail Platform using NVIDIA Build and LLM-as-a-Judge",
    lifespan=lifespan
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API v1 Routers
api_v1_prefix = settings.API_V1_STR
app.include_router(projects_router, prefix=api_v1_prefix)
app.include_router(models_router, prefix=api_v1_prefix)
app.include_router(evaluations_router, prefix=api_v1_prefix)
app.include_router(datasets_router, prefix=api_v1_prefix)
app.include_router(dashboard_router, prefix=api_v1_prefix)
app.include_router(settings_router, prefix=api_v1_prefix)
app.include_router(prompts_router, prefix=api_v1_prefix)
app.include_router(prompt_evaluations_router, prefix=api_v1_prefix)
app.include_router(guardrails_router, prefix=api_v1_prefix)
app.include_router(optimizations_router, prefix=api_v1_prefix)
app.include_router(orchestrator_router, prefix=api_v1_prefix)


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "database": "connected"
    }


# Mount Frontend Dist if built
frontend_dist_path = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if frontend_dist_path.exists():
    app.mount("/assets", StaticFiles(directory=str(frontend_dist_path / "assets")), name="assets")

    @app.get("/{full_path:path}")
    async def serve_frontend_spa(full_path: str):
        # Don't intercept API routes or health
        if full_path.startswith("api") or full_path.startswith("health") or full_path.startswith("docs") or full_path.startswith("openapi.json"):
            return None
        file_path = frontend_dist_path / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(file_path)
        return FileResponse(frontend_dist_path / "index.html")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app.main:app", host="127.0.0.1", port=8000, reload=True)
