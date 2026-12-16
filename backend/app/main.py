import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import settings
from app.db import SessionLocal
from app.routes import agents, auth, runs, sandbox, tests, usage, monitoring, members
from app.runner import worker_loop

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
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

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

for module in (auth, agents, tests, runs, sandbox, usage, monitoring, members):
    app.include_router(module.router, prefix="/api")


@app.get("/api/health", tags=["Health"])
def health():
    with SessionLocal() as db:
        db.execute(text("select 1"))
    return {"status": "ok", "llm_configured": bool(settings.LLM_API_KEY)}
