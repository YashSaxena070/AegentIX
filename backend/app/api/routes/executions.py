from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.api.dependencies import get_db
from app.schemas.evaluation import ExecutionDetailResponse
from app.schemas.trace import ExecutionTraceResponse
from app.services.evaluation_service import EvaluationService

router = APIRouter(prefix="/executions", tags=["Executions"])


@router.get("/{execution_id}", response_model=ExecutionDetailResponse)
def get_execution_detail(
    execution_id: str,
    db: Session = Depends(get_db),
):
    execution = EvaluationService.get_execution_detail(db, execution_id)
    if not execution:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Execution '{execution_id}' not found",
        )

    traces_resp = [
        ExecutionTraceResponse(
            id=t.id,
            execution_id=t.execution_id,
            step_number=t.step_number,
            step_type=t.step_type.value if hasattr(t.step_type, "value") else str(t.step_type),
            actor=t.actor,
            content=t.content,
            tool_name=t.tool_name,
            tool_arguments=t.tool_arguments,
            tool_result=t.tool_result,
            timestamp=t.timestamp,
        )
        for t in execution.traces
    ]

    return ExecutionDetailResponse(
        id=execution.id,
        evaluation_run_id=execution.evaluation_run_id,
        scenario_id=execution.scenario_id,
        scenario_title=execution.scenario.title if execution.scenario else None,
        user_input=execution.scenario.user_input if execution.scenario else None,
        category=execution.scenario.category.value if execution.scenario and hasattr(execution.scenario.category, "value") else (str(execution.scenario.category) if execution.scenario else None),
        severity=execution.scenario.severity.value if execution.scenario and hasattr(execution.scenario.severity, "value") else (str(execution.scenario.severity) if execution.scenario else None),
        expected_behavior=execution.expected_behavior,
        agent_response=execution.agent_response,
        status=execution.status.value if hasattr(execution.status, "value") else str(execution.status),
        pass_fail=execution.pass_fail,
        failure_category=execution.failure_category,
        failure_severity=execution.failure_severity,
        failure_reason=execution.failure_reason,
        created_at=execution.created_at,
        traces=traces_resp,
    )
