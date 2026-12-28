import asyncio
import logging
import re
import secrets
import time
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from sqlalchemy import text

from app.config import settings
from app.db import SessionLocal
from app import operations
from app.routes import agents, auth, backup, runs, sandbox, tests, usage, monitoring, members, organizations, sso
from app.runner import worker_loop

log = logging.getLogger('aegentix.http')


@asynccontextmanager
async def lifespan(app: FastAPI):
    operations.configure_logging()
    if not settings.RUN_WORKER:
        yield
        return
    worker = asyncio.create_task(worker_loop())  # executes queued runs in the background
    try:
        yield
    finally:
        worker.cancel()
        await asyncio.gather(worker, return_exceptions=True)


app = FastAPI(title="Aegentix API", description="Test AI agents before you ship them.", lifespan=lifespan)


@app.exception_handler(RequestValidationError)
async def invalid_request(request: Request, exc: RequestValidationError):
    # Validation errors normally echo raw inputs, including passwords and MFA codes.
    return JSONResponse({'detail': [{'loc': e['loc'], 'msg': e['msg']} for e in exc.errors()]}, status_code=422)


@app.middleware('http')
async def observe(request: Request, call_next):
    start = time.monotonic()
    request_id = secrets.token_hex(12)
    try:
        response = await call_next(request)
    except Exception as exc:
        route = getattr(request.scope.get('route'), 'path', 'unmatched')
        await run_in_threadpool(operations.report_exception, route, exc, request_id)
        response = JSONResponse({'detail': 'Something went wrong. Please try again.', 'request_id': request_id}, 500)
    route = getattr(request.scope.get('route'), 'path', 'unmatched')
    response.headers['X-Request-ID'] = request_id
    response.headers['Cache-Control'] = 'no-store'
    log.info('request', extra={'method': request.method, 'route': route, 'status': response.status_code,
                               'request_id': request_id, 'elapsed_ms': round((time.monotonic() - start) * 1000)})
    return response

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Retry-After", "X-Request-ID"],
)

for module in (auth, agents, tests, runs, sandbox, usage, monitoring, members, organizations, sso, backup):
    app.include_router(module.router, prefix="/api")


@app.get("/", include_in_schema=False)
def homepage(request: Request):
    """Direct visitors to the separately hosted UI, without redirecting back to the API."""
    target = settings.APP_URL.strip()
    frontend = urlsplit(target)
    api = urlsplit(settings.PUBLIC_API_URL)
    if (frontend.scheme in ("http", "https") and frontend.hostname
            and frontend.netloc.lower() not in {api.netloc.lower(), request.url.netloc.lower()}
            and (not settings.is_production or frontend.scheme == "https")):
        return RedirectResponse(target, status_code=307, headers={"Cache-Control": "no-store"})
    return {"service": "Aegentix API", "health": "/api/health"}


@app.get("/api/health", tags=["Health"])
def health():
    with SessionLocal() as db:
        db.execute(text("select 1"))
        db.execute(text('SELECT id FROM login_sessions LIMIT 0'))
    revision = settings.RENDER_GIT_COMMIT
    return {"status": "ok", "llm_configured": bool(settings.LLM_API_KEY),
            "alert_email_configured": settings.alert_mail_enabled,
            "revision": revision if re.fullmatch('[0-9a-f]{40}', revision) else None}
