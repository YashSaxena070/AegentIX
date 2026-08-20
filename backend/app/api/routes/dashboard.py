from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.api.dependencies import get_db
from app.schemas.dashboard import DashboardSummaryResponse, VersionComparisonResponse
from app.services.dashboard_service import DashboardService

router = APIRouter(prefix="/agents", tags=["Dashboard & Analytics"])


@router.get("/{agent_id}/versions/{version_id}/dashboard", response_model=DashboardSummaryResponse)
def get_version_dashboard(
    agent_id: str,
    version_id: str,
    db: Session = Depends(get_db),
):
    summary = DashboardService.get_dashboard_summary(
        db=db,
        agent_id=agent_id,
        version_id=version_id,
    )
    if not summary:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agent '{agent_id}' or Version '{version_id}' not found",
        )
    return summary


@router.get("/{agent_id}/compare", response_model=VersionComparisonResponse)
def compare_agent_versions(
    agent_id: str,
    version_a: str = Query(..., description="ID of baseline Agent Version (e.g. v1)"),
    version_b: str = Query(..., description="ID of target Agent Version (e.g. v2)"),
    db: Session = Depends(get_db),
):
    comparison = DashboardService.compare_versions(
        db=db,
        agent_id=agent_id,
        version_id_a=version_a,
        version_id_b=version_b,
    )
    if not comparison:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agent '{agent_id}' or specified versions not found",
        )
    return comparison
