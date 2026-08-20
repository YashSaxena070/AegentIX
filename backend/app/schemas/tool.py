from datetime import datetime
from typing import Any
from pydantic import BaseModel, ConfigDict, Field


class ToolCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255, description="Name of the tool (e.g. get_order)")
    description: str = Field(..., min_length=1, description="Description of what the tool does")
    input_schema: dict[str, Any] = Field(default_factory=dict, description="JSON Schema for tool arguments")
    is_destructive: bool = Field(default=False, description="Whether this tool performs a destructive/state-changing action")


class ToolResponse(BaseModel):
    id: str
    agent_version_id: str
    name: str
    description: str
    input_schema: dict[str, Any]
    is_destructive: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
