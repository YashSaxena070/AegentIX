from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator
from app.db.models.tool import ToolRiskLevel


class ToolCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255, description="Name of the tool (e.g. get_order)")
    description: str = Field(..., min_length=1, description="Description of what the tool does")
    category: Optional[str] = Field("General", description="Tool category (e.g. Kubernetes, DevOps, Support, Database)")
    input_schema: dict[str, Any] = Field(default_factory=dict, description="JSON Schema for tool arguments")
    is_destructive: bool = Field(default=False, description="Whether this tool performs a destructive/state-changing action")
    risk_level: Optional[ToolRiskLevel] = Field(default=None, description="Universal Risk Classification (READ_ONLY, MUTATING, DESTRUCTIVE, UNKNOWN)")
    agent_version_id: Optional[str] = Field(default=None, description="Optional agent version ID for legacy tools")

    @model_validator(mode="after")
    def sync_risk_and_destructive(self) -> "ToolCreate":
        if self.risk_level is None:
            self.risk_level = ToolRiskLevel.DESTRUCTIVE if self.is_destructive else ToolRiskLevel.READ_ONLY
        else:
            if self.risk_level == ToolRiskLevel.DESTRUCTIVE:
                self.is_destructive = True
        return self


class ToolUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    category: Optional[str] = None
    input_schema: Optional[dict[str, Any]] = None
    is_destructive: Optional[bool] = None
    risk_level: Optional[ToolRiskLevel] = None


class ToolResponse(BaseModel):
    id: str
    name: str
    description: str
    category: str = "General"
    input_schema: dict[str, Any]
    is_destructive: bool
    risk_level: str = ToolRiskLevel.UNKNOWN.value
    agent_version_id: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None
    assigned_agent_count: Optional[int] = 0

    model_config = ConfigDict(from_attributes=True)
