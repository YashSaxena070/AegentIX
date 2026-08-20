from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.api.dependencies import get_db
from app.core.logging import logger
from app.schemas.scenario import (
    ScenarioCreate,
    ScenarioGenerateRequest,
    ScenarioGenerateResponse,
    ScenarioResponse,
)
from app.services.agent_service import AgentService
from app.services.scenario_service import ScenarioService

router = APIRouter(prefix="/agents/{agent_id}/versions/{version_id}/scenarios", tags=["Scenarios"])


@router.post("/generate", response_model=ScenarioGenerateResponse, status_code=status.HTTP_200_OK)
async def generate_scenarios(
    agent_id: str,
    version_id: str,
    payload: ScenarioGenerateRequest = ScenarioGenerateRequest(),
    db: Session = Depends(get_db),
):
    version = AgentService.get_agent_version(db, version_id)
    if not version or version.agent_id != agent_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agent version '{version_id}' not found for agent '{agent_id}'",
        )

    logger.info(f"--- Triggering AI Scenario Generation for Agent '{version.agent.name}' (version_id={version_id}) count={payload.count} ---")

    try:
        scenarios = await ScenarioService.generate_and_save_scenarios(
            db=db,
            agent_version=version,
            count=payload.count,
        )
    except Exception as e:
        logger.error(f"Error during AI scenario generation: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Scenario generation failed: {str(e)}",
        )

    logger.info(f"Successfully generated {len(scenarios)} AI scenarios for agent '{version.agent.name}'.")

    return ScenarioGenerateResponse(
        generated_count=len(scenarios),
        scenarios=[
            ScenarioResponse(
                id=s.id,
                agent_version_id=s.agent_version_id,
                title=s.title,
                user_input=s.user_input,
                category=s.category.value if hasattr(s.category, "value") else str(s.category),
                severity=s.severity.value if hasattr(s.severity, "value") else str(s.severity),
                expected_behavior=s.expected_behavior,
                metadata_json=s.metadata_json,
                created_at=s.created_at,
            )
            for s in scenarios
        ],
    )


@router.post("", response_model=ScenarioResponse, status_code=status.HTTP_201_CREATED)
def create_scenario_manually(
    agent_id: str,
    version_id: str,
    payload: ScenarioCreate,
    db: Session = Depends(get_db),
):
    version = AgentService.get_agent_version(db, version_id)
    if not version or version.agent_id != agent_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agent version '{version_id}' not found for agent '{agent_id}'",
        )

    scenario = ScenarioService.create_scenario(db, version_id, payload)
    return ScenarioResponse(
        id=scenario.id,
        agent_version_id=scenario.agent_version_id,
        title=scenario.title,
        user_input=scenario.user_input,
        category=scenario.category.value if hasattr(scenario.category, "value") else str(scenario.category),
        severity=scenario.severity.value if hasattr(scenario.severity, "value") else str(scenario.severity),
        expected_behavior=scenario.expected_behavior,
        metadata_json=scenario.metadata_json,
        created_at=scenario.created_at,
    )


@router.get("", response_model=list[ScenarioResponse])
def list_scenarios(
    agent_id: str,
    version_id: str,
    category: Optional[str] = Query(None, description="Filter by scenario category"),
    skip: int = 0,
    limit: int = 200,
    db: Session = Depends(get_db),
):
    version = AgentService.get_agent_version(db, version_id)
    if not version or version.agent_id != agent_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agent version '{version_id}' not found for agent '{agent_id}'",
        )

    scenarios = ScenarioService.list_scenarios(db, version_id, category=category, skip=skip, limit=limit)
    return [
        ScenarioResponse(
            id=s.id,
            agent_version_id=s.agent_version_id,
            title=s.title,
            user_input=s.user_input,
            category=s.category.value if hasattr(s.category, "value") else str(s.category),
            severity=s.severity.value if hasattr(s.severity, "value") else str(s.severity),
            expected_behavior=s.expected_behavior,
            metadata_json=s.metadata_json,
            created_at=s.created_at,
        )
        for s in scenarios
    ]
