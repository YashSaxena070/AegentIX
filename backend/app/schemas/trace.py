from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, ConfigDict


class ExecutionTraceResponse(BaseModel):
    id: str
    execution_id: str
    step_number: int
    step_type: str
    actor: str
    content: Optional[str] = None
    tool_name: Optional[str] = None
    tool_arguments: Optional[dict[str, Any]] = None
    tool_result: Optional[dict[str, Any]] = None
    tool_metadata: Optional[dict[str, Any]] = None
    timestamp: datetime

    model_config = ConfigDict(from_attributes=True)
