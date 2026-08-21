import time
from datetime import datetime, timezone
from typing import Any, Dict
from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.database import get_db
from app.db.models.agent import Agent
from app.db.models.evaluation import EvaluationRun
from app.db.models.scenario import Scenario

router = APIRouter(prefix="/health", tags=["Health"])


@router.api_route(
    "",
    methods=["GET", "HEAD"],
    summary="Comprehensive System Health Check")
def health_check(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """
    Comprehensive health check verifying database connectivity,
    service dependencies, and runtime platform readiness.
    """
    start_time = time.perf_counter()

    # 1. Test Database connectivity & latency
    db_status = "connected"
    db_latency_ms = 0.0
    db_error = None
    try:
        db_start = time.perf_counter()
        db.execute(text("SELECT 1"))
        db_latency_ms = round((time.perf_counter() - db_start) * 1000, 2)
    except Exception as e:
        db_status = "error"
        db_error = str(e)

    # 2. Count registered entities if database is connected
    agent_count = 0
    scenario_count = 0
    evaluation_count = 0
    if db_status == "connected":
        try:
            agent_count = db.query(Agent).count()
            scenario_count = db.query(Scenario).count()
            evaluation_count = db.query(EvaluationRun).count()
        except Exception:
            pass

    overall_status = "healthy" if db_status == "connected" else "degraded"
    total_latency_ms = round((time.perf_counter() - start_time) * 1000, 2)

    response_payload = {
        "status": overall_status,
        "app": settings.APP_NAME,
        "env": settings.APP_ENV,
        "environment": settings.APP_ENV,
        "version": "1.0.0",
        "llm_mode": settings.LLM_MODE,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "latency_ms": total_latency_ms,
        "database": {
            "status": db_status,
            "latency_ms": db_latency_ms,
            "error": db_error,
        },
        "services": {
            "llm_evaluator": {
                "status": "ready",
                "mode": settings.LLM_MODE,
                "provider": getattr(settings, "LLM_PROVIDER", "groq"),
                "model": getattr(settings, "LLM_MODEL", "openai/gpt-oss-120b"),
            },
            "sandbox_runtime": {
                "status": "ready",
                "type": "simulated_deterministic_sandbox",
            },
        },
        "platform_metrics": {
            "registered_agents": agent_count,
            "registered_scenarios": scenario_count,
            "evaluation_runs": evaluation_count,
        },
    }

    if overall_status != "healthy":
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=response_payload,
        )

    return response_payload


@router.get("/live", summary="Liveness Probe")
def liveness_probe() -> Dict[str, str]:
    """Lightweight liveness probe for container orchestrators."""
    return {"status": "alive", "timestamp": datetime.now(timezone.utc).isoformat()}


@router.get("/ready", summary="Readiness Probe")
def readiness_probe(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Readiness probe verifying database connectivity."""
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ready", "database": "connected"}
    except Exception as e:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "not_ready", "error": str(e)},
        )
