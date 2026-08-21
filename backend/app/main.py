from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.router import api_router
from app.core.config import settings
from app.core.logging import logger
from app.db.database import Base, engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure tables are created (especially helpful for SQLite / quickstart)
    Base.metadata.create_all(bind=engine)
    logger.info(f"AgentGuard backend started in {settings.APP_ENV} mode (LLM_MODE={settings.LLM_MODE})")
    yield
    logger.info("AgentGuard backend shutting down.")


app = FastAPI(
    title=settings.APP_NAME,
    description="AgentGuard — AI Agent Evaluation & Reliability Engine API",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from fastapi import Request, status
from fastapi.responses import JSONResponse

# Global exception handler for safe, normalized API error responses
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled server error on {request.method} {request.url.path}: {str(exc)}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An internal server error occurred while processing your request."},
    )

# Include API Router
app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "env": settings.APP_ENV,
        "llm_mode": settings.LLM_MODE,
    }


@app.get("/", tags=["Root"])
def root():
    return {
        "message": "Welcome to AgentGuard API",
        "docs": "/docs",
        "health": "/health",
        "api_v1": settings.API_V1_PREFIX,
    }
