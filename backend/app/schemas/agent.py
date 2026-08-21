from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, ConfigDict, Field
from app.schemas.tool import ToolResponse


class AgentCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255, description="Name of the agent")
    description: Optional[str] = Field(None, description="Detailed description of agent purpose")
    system_prompt: Optional[str] = Field(None, description="Initial system prompt for Version 1")
    task_description: Optional[str] = Field(None, description="Initial task description for Version 1")
    status: Optional[str] = Field("active", description="Status of the agent: active, draft, archived")


class AgentUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    status: Optional[str] = None
    system_prompt: Optional[str] = None
    task_description: Optional[str] = None


class AgentToolAssignRequest(BaseModel):
    tool_ids: List[str] = Field(..., min_length=1, description="List of tool IDs to assign to the agent")


class AgentResponse(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    status: str = "active"
    created_at: datetime
    updated_at: datetime
    version_count: Optional[int] = 0
    tool_count: Optional[int] = 0
    execution_count: Optional[int] = 0
    system_prompt: Optional[str] = None
    task_description: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class AgentVersionCreate(BaseModel):
    system_prompt: str = Field(..., min_length=1, description="System prompt for the agent")
    task_description: str = Field(..., min_length=1, description="Description of the task/role")
    clone_from_version_id: Optional[str] = Field(None, description="Optional ID of base version to copy tools and scenarios from")
    clone_tools_from_version_id: Optional[str] = Field(None, description="Optional ID of base version to copy tools from")
    clone_scenarios_from_version_id: Optional[str] = Field(None, description="Optional ID of base version to copy scenarios from")


class AgentVersionResponse(BaseModel):
    id: str
    agent_id: str
    version_number: int
    system_prompt: str
    task_description: str
    created_at: datetime
    tool_count: Optional[int] = 0
    scenario_count: Optional[int] = 0
    tools: Optional[list[ToolResponse]] = None

    model_config = ConfigDict(from_attributes=True)


class AgentDetailResponse(AgentResponse):
    versions: list[AgentVersionResponse] = []
    tools: Optional[list[ToolResponse]] = None
