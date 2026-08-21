from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.api.router import api_router
from app.core.config import settings
from app.core.logging import logger
from app.db.database import Base, engine, init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure tables are created and migrated
    init_db()
    logger.info(f"Aegentix backend started in {settings.APP_ENV} mode (LLM_MODE={settings.LLM_MODE})")
    yield
    logger.info("Aegentix backend shutting down.")


app = FastAPI(
    title=settings.APP_NAME,
    description="Aegentix — AI Agent Evaluation & Reliability Engine API",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS middleware (Supports https://aegentix.vercel.app, preview subdomains, and local dev)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global exception handler for safe, normalized API error responses
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled server error on {request.method} {request.url.path}: {str(exc)}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An internal server error occurred while processing your request."},
    )

from app.api.routes.health import router as health_router, health_check as comprehensive_health_check
from app.db.database import get_db
from sqlalchemy.orm import Session

# Include API Router (/api)
app.include_router(api_router, prefix=settings.API_V1_PREFIX)

# Also support /api/v1 prefix and root health probes
app.include_router(health_router, prefix="/api/v1")
app.include_router(health_router)


@app.get("/", tags=["Root"])
def root():
    return {
        "message": "Welcome to Aegentix API",
        "docs": "/docs",
        "health": "/health",
        "api_v1": settings.API_V1_PREFIX,
    }
