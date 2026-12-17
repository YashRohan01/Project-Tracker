import sys
from pathlib import Path

# Ensure backend root is on sys.path
_backend_root = Path(__file__).resolve().parent.parent
if str(_backend_root) not in sys.path:
    sys.path.insert(0, str(_backend_root))

import logging
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException
from starlette.responses import Response

from app.common.config.settings import get_settings
from app.common.db.bootstrap import init_db
from app.common.db.session import dispose_engine
from app.common.errors.handlers import register_exception_handlers
from app.common.security.middleware import BodySizeLimitMiddleware, SecurityHeadersMiddleware
from router import api_router
from routes.health import router as health_router

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("lanework.gateway")

# The built site (`npm run build`). Absent in development, where Vite serves it.
SITE_DIR = _backend_root.parent / "frontend" / "dist"


class SiteFiles(StaticFiles):
    """The built single-page app: an unknown path is one of its own routes, so
    it gets index.html rather than a 404."""

    async def get_response(self, path: str, scope) -> Response:
        if path == "api" or path.startswith(("api/", "api\\")):
            raise HTTPException(status_code=404)
        try:
            response = await super().get_response(path, scope)
        except HTTPException as exc:
            if exc.status_code != 404:
                raise
            response = await super().get_response("index.html", scope)
        # Files under assets/ have their content's hash in the name.
        immutable = path.startswith(("assets/", "assets\\")) and response.status_code == 200
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable" if immutable else "no-cache"
        return response


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    init_db()
    yield
    dispose_engine()


def create_app() -> FastAPI:
    settings = get_settings()

    # Fail fast rather than serve with a config that leaves the app open.
    insecure = settings.insecure_config_errors()
    if insecure:
        raise RuntimeError("Refusing to start with insecure settings:\n- " + "\n- ".join(insecure))
    logger.info("Starting %s (env=%s) for %s", settings.app_name, settings.app_env, settings.site_url)

    # The API reference is a development aid, not something to publish.
    docs = {} if settings.is_local_dev else {"docs_url": None, "redoc_url": None, "openapi_url": None}
    app = FastAPI(title=f"{settings.app_name} API", lifespan=lifespan, **docs)

    # No CORS: the site and the API share one origin (Vite proxies /api in
    # development), so browsers keep every other site from reading responses.
    app.add_middleware(BodySizeLimitMiddleware)
    app.add_middleware(SecurityHeadersMiddleware, https=not settings.is_local_dev)

    @app.middleware("http")
    async def log_requests(request: Request, call_next):
        started_at = time.perf_counter()
        response = await call_next(request)
        if request.url.path != "/health":
            duration_ms = round((time.perf_counter() - started_at) * 1000, 1)
            # The path only: an OAuth callback's query string holds its code.
            logger.info("%s %s -> %s (%sms)", request.method, request.url.path, response.status_code, duration_ms)
        return response

    register_exception_handlers(app)
    app.include_router(health_router)
    app.include_router(api_router, prefix="/api/v1")
    if SITE_DIR.is_dir() and not settings.dev_reload:
        app.mount("/", SiteFiles(directory=SITE_DIR, html=True), name="site")
    return app
