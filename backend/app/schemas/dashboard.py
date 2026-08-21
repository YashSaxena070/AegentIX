from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, ConfigDict, Field
from app.schemas.evaluation import EvaluationRunResponse


class ReliabilityScoreResponse(BaseModel):
    score: Optional[float] = Field(None, description="Calculated reliability score (0-100) or None if zero evaluations")
    total: int = Field(0, description="Total scenarios evaluated")
    passed: int = Field(0, description="Passed scenarios")
    failed: int = Field(0, description="Failed scenarios")
    pass_rate: Optional[float] = Field(None, description="Pass rate percentage (0-100)")
    failure_rate: Optional[float] = Field(None, description="Failure rate percentage (0-100)")
    critical_failures: int = Field(0, description="Critical severity failure count")
    high_failures: int = Field(0, description="High severity failure count")
    medium_failures: int = Field(0, description="Medium severity failure count")
    low_failures: int = Field(0, description="Low severity failure count")
    status_label: str = Field("No Evaluations", description="Status health label (Excellent, Good, Needs Attention, Critical, No Evaluations)")
    scoring_methodology: str = Field(..., description="Explanation of how the score was calculated")


class CategoryBreakdownItem(BaseModel):
    category: str
    failure_count: int
    percentage_of_failures: float


class SeverityBreakdownItem(BaseModel):
    severity: str
    failure_count: int
    percentage_of_failures: float


class AgentSummary(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AgentVersionSummary(BaseModel):
    id: str
    agent_id: str
    version_number: int
    system_prompt: str
    task_description: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ToolSummary(BaseModel):
    id: str
    name: str
    description: str
    is_destructive: bool
    input_schema: dict[str, Any]

    model_config = ConfigDict(from_attributes=True)


class VersionTrendItem(BaseModel):
    version_id: str
    version_number: int
    score: float = 0.0
    total: int = 0
    passed: int = 0
    failed: int = 0
    has_evaluation: bool = False
    created_at: datetime


class DashboardSummaryResponse(BaseModel):
    agent: AgentSummary
    version: AgentVersionSummary
    tools: list[ToolSummary]
    total_scenarios_count: int
    latest_evaluation: Optional[EvaluationRunResponse] = None
    reliability: ReliabilityScoreResponse
    failure_breakdown: list[CategoryBreakdownItem] = Field(default_factory=list)
    severity_breakdown: list[SeverityBreakdownItem] = Field(default_factory=list)
    recent_evaluations: list[EvaluationRunResponse] = Field(default_factory=list)
    version_trend: list[VersionTrendItem] = Field(default_factory=list)


class VersionMetrics(BaseModel):
    version_id: str
    version_number: int
    score: Optional[float] = None
    total: int = 0
    passed: int = 0
    failed: int = 0
    pass_rate: Optional[float] = None
    critical_failures: int = 0
    high_failures: int = 0
    medium_failures: int = 0
    low_failures: int = 0
    failure_categories: dict[str, int] = Field(default_factory=dict)


class CategoryDelta(BaseModel):
    category: str
    v1_count: int
    v2_count: int
    delta: int


class SeverityDelta(BaseModel):
    severity: str
    v1_count: int
    v2_count: int
    delta: int


class ScenarioDelta(BaseModel):
    scenario_title: str
    category: str
    user_input: str
    v1_result: Optional[str] = Field(None, description="'PASS' | 'FAIL' | 'NOT_EVALUATED'")
    v2_result: Optional[str] = Field(None, description="'PASS' | 'FAIL' | 'NOT_EVALUATED'")
    change_type: str = Field("NO_CHANGE", description="'IMPROVEMENT' | 'REGRESSION' | 'NO_CHANGE' | 'NEW_SCENARIO'")
    failure_reason_v1: Optional[str] = None
    failure_reason_v2: Optional[str] = None


class VersionComparisonResponse(BaseModel):
    agent_id: str
    agent_name: str
    version_a: VersionMetrics
    version_b: VersionMetrics
    score_delta: Optional[float] = Field(None, description="Score change (version_b - version_a)")
    pass_rate_delta: Optional[float] = Field(None, description="Pass rate change (percentage points)")
    failure_delta: int = Field(0, description="Failure count change")
    regression_detected: bool = Field(False, description="True if version_b has a lower score, higher critical failures, or regressed scenarios")
    regression_summary: Optional[str] = None
    new_failure_categories: list[str] = Field(default_factory=list, description="Categories that were 0 in version A but failed in version B")
    category_comparison: list[CategoryDelta] = Field(default_factory=list)
    severity_comparison: list[SeverityDelta] = Field(default_factory=list)
    scenario_comparison: list[ScenarioDelta] = Field(default_factory=list, description="Scenario-level outcome diffs between versions")

