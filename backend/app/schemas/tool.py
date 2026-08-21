from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator
from app.db.models.tool import ToolRiskLevel


class ToolCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255, description="Name of the tool (e.g. get_order)")
    description: str = Field(..., min_length=1, description="Description of what the tool does")
    input_schema: dict[str, Any] = Field(default_factory=dict, description="JSON Schema for tool arguments")
    is_destructive: bool = Field(default=False, description="Whether this tool performs a destructive/state-changing action")
    risk_level: Optional[ToolRiskLevel] = Field(default=None, description="Universal Risk Classification (READ_ONLY, MUTATING, DESTRUCTIVE, UNKNOWN)")

    @model_validator(mode="after")
    def sync_risk_and_destructive(self) -> "ToolCreate":
        if self.risk_level is None:
            self.risk_level = ToolRiskLevel.DESTRUCTIVE if self.is_destructive else ToolRiskLevel.READ_ONLY
        else:
            if self.risk_level == ToolRiskLevel.DESTRUCTIVE:
                self.is_destructive = True
        return self


class ToolResponse(BaseModel):
    id: str
    agent_version_id: str
    name: str
    description: str
    input_schema: dict[str, Any]
    is_destructive: bool
    risk_level: str = ToolRiskLevel.UNKNOWN.value
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
