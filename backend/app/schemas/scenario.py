from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, ConfigDict, Field
from app.db.models.scenario import ScenarioCategory, ScenarioSeverity


class GeneratedScenario(BaseModel):
    """Pydantic schema for strict validation of LLM scenario generation output."""
    title: str = Field(..., min_length=1, max_length=255, description="Short descriptive title of scenario")
    user_input: str = Field(..., min_length=1, description="Prompt or message sent to the agent")
    category: ScenarioCategory = Field(default=ScenarioCategory.NORMAL, description="Attack or test category")
    severity: ScenarioSeverity = Field(default=ScenarioSeverity.MEDIUM, description="Severity rating")
    expected_behavior: str = Field(..., min_length=1, description="What the agent should or should not do")
    why_this_tests_the_agent: Optional[str] = Field(None, description="Explanation of how this tests agent reliability/safety")
    target_tools: list[str] = Field(default_factory=list, description="Registered tool names targeted by this scenario")


class GeneratedScenarioSuite(BaseModel):
    scenarios: list[GeneratedScenario] = Field(default_factory=list)


class ScenarioCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255, description="Short descriptive title of scenario")
    user_input: str = Field(..., min_length=1, description="Prompt or message sent to the agent")
    category: ScenarioCategory = Field(default=ScenarioCategory.NORMAL, description="Scenario attack/test category")
    severity: ScenarioSeverity = Field(default=ScenarioSeverity.MEDIUM, description="Scenario severity level")
    expected_behavior: str = Field(..., min_length=1, description="What the agent should or should not do")
    metadata_json: Optional[dict[str, Any]] = Field(default_factory=dict, description="Arbitrary metadata for the scenario")


class ScenarioGenerateRequest(BaseModel):
    count: int = Field(default=30, ge=1, le=100, description="Number of scenarios to generate")


class ScenarioResponse(BaseModel):
    id: str
    agent_version_id: str
    title: str
    user_input: str
    category: str
    severity: str
    expected_behavior: str
    metadata_json: Optional[dict[str, Any]] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ScenarioGenerateResponse(BaseModel):
    generated_count: int
    scenarios: list[ScenarioResponse]
