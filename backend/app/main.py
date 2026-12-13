from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import api_router
from app.core.config import PROJECT_ROOT, get_settings
from app.core.logging import configure_logging, get_logger, log_event
from app.db.session import init_db

log = get_logger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    configure_logging()
    settings = get_settings()
    init_db()
    log_event(log, "startup", **settings.public_summary())
    if not settings.llm_configured:
        log.warning(
            "ADAPTION_API_KEY not configured: intake will use the deterministic lexicon "
            "fallback only. Requirements are never model-generated, so results stay valid."
        )
    yield
    log_event(log, "shutdown")


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.version,
        description=(
            "CounterSlot AI - deterministic document rules and labelled centre status. "
            "Independent hackathon project; not an official government service."
        ),
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
        allow_headers=["Content-Type", "X-Operator-Token", "X-Session-Token"],
    )
    app.include_router(api_router, prefix=settings.api_v1_prefix)

    dist_dir = (PROJECT_ROOT / "frontend" / "dist").resolve()
    index_html = dist_dir / "index.html"
    if index_html.is_file():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path.startswith("api/") or full_path == "api":
                raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "API route not found."})
            if full_path:
                candidate = (dist_dir / full_path).resolve()
                if candidate.is_file() and candidate.is_relative_to(dist_dir):
                    return FileResponse(candidate)
            return FileResponse(index_html)

    return app


app = create_app()
