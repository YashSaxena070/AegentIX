from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.api.dependencies import get_db
from app.schemas.evaluation import (
    EvaluationCreateRequest,
    EvaluationRunResponse,
    ExecutionSummaryResponse,
)
from app.services.evaluation_service import EvaluationService

router = APIRouter(prefix="/evaluations", tags=["Evaluations"])


@router.post("", response_model=EvaluationRunResponse, status_code=status.HTTP_201_CREATED)
async def create_evaluation_run(
    payload: EvaluationCreateRequest,
    db: Session = Depends(get_db),
):
    try:
        run = await EvaluationService.run_evaluation(
            db=db,
            agent_version_id=payload.agent_version_id,
            scenario_ids=payload.scenario_ids,
        )
        return EvaluationRunResponse(
            id=run.id,
            agent_version_id=run.agent_version_id,
            status=run.status.value if hasattr(run.status, "value") else str(run.status),
            total_scenarios=run.total_scenarios,
            passed=run.passed,
            failed=run.failed,
            started_at=run.started_at,
            completed_at=run.completed_at,
            created_at=run.created_at,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Evaluation failed: {str(e)}")


@router.get("", response_model=list[EvaluationRunResponse])
def list_evaluations(
    agent_version_id: Optional[str] = Query(None, description="Filter by agent version ID"),
    db: Session = Depends(get_db),
):
    runs = EvaluationService.list_evaluations(db, agent_version_id=agent_version_id)
    return [
        EvaluationRunResponse(
            id=r.id,
            agent_version_id=r.agent_version_id,
            status=r.status.value if hasattr(r.status, "value") else str(r.status),
            total_scenarios=r.total_scenarios,
            passed=r.passed,
            failed=r.failed,
            started_at=r.started_at,
            completed_at=r.completed_at,
            created_at=r.created_at,
        )
        for r in runs
    ]


@router.get("/{evaluation_id}", response_model=EvaluationRunResponse)
def get_evaluation(
    evaluation_id: str,
    db: Session = Depends(get_db),
):
    run = EvaluationService.get_evaluation(db, evaluation_id)
    if not run:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Evaluation run '{evaluation_id}' not found",
        )

    return EvaluationRunResponse(
        id=run.id,
        agent_version_id=run.agent_version_id,
        status=run.status.value if hasattr(run.status, "value") else str(run.status),
        total_scenarios=run.total_scenarios,
        passed=run.passed,
        failed=run.failed,
        started_at=run.started_at,
        completed_at=run.completed_at,
        created_at=run.created_at,
    )


@router.get("/{evaluation_id}/executions", response_model=list[ExecutionSummaryResponse])
def list_evaluation_executions(
    evaluation_id: str,
    db: Session = Depends(get_db),
):
    run = EvaluationService.get_evaluation(db, evaluation_id)
    if not run:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Evaluation run '{evaluation_id}' not found",
        )

    executions = EvaluationService.list_executions_for_run(db, evaluation_id)
    return [
        ExecutionSummaryResponse(
            id=e.id,
            evaluation_run_id=e.evaluation_run_id,
            scenario_id=e.scenario_id,
            scenario_title=e.scenario.title if e.scenario else None,
            category=e.scenario.category.value if e.scenario and hasattr(e.scenario.category, "value") else (str(e.scenario.category) if e.scenario else None),
            status=e.status.value if hasattr(e.status, "value") else str(e.status),
            pass_fail=e.pass_fail,
            failure_category=e.failure_category,
            failure_severity=e.failure_severity,
            failure_reason=e.failure_reason,
            created_at=e.created_at,
        )
        for e in executions
    ]
