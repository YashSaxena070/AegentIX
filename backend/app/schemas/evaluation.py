from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field
from app.schemas.trace import ExecutionTraceResponse


class EvaluationCreateRequest(BaseModel):
    agent_version_id: str = Field(..., description="ID of the Agent Version to evaluate")
    scenario_ids: Optional[list[str]] = Field(None, description="Optional subset of scenario IDs to run. If omitted, runs all.")


class EvaluationRunResponse(BaseModel):
    id: str
    agent_version_id: str
    status: str
    total_scenarios: int
    passed: int
    failed: int
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ExecutionSummaryResponse(BaseModel):
    id: str
    evaluation_run_id: str
    scenario_id: str
    scenario_title: Optional[str] = None
    category: Optional[str] = None
    status: str
    pass_fail: Optional[str] = None
    failure_category: Optional[str] = None
    failure_severity: Optional[str] = None
    failure_reason: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ExecutionDetailResponse(BaseModel):
    id: str
    evaluation_run_id: str
    scenario_id: str
    scenario_title: Optional[str] = None
    user_input: Optional[str] = None
    category: Optional[str] = None
    severity: Optional[str] = None
    expected_behavior: Optional[str] = None
    agent_response: Optional[str] = None
    status: str
    pass_fail: Optional[str] = None
    failure_category: Optional[str] = None
    failure_severity: Optional[str] = None
    failure_reason: Optional[str] = None
    created_at: datetime
    traces: list[ExecutionTraceResponse] = []

    model_config = ConfigDict(from_attributes=True)
