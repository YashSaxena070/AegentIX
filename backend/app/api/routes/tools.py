from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.api.dependencies import get_db
from app.schemas.tool import ToolCreate, ToolResponse
from app.services.agent_service import AgentService
from app.services.tool_service import ToolService

router = APIRouter(prefix="/agents/{agent_id}/versions/{version_id}/tools", tags=["Tools"])


@router.post("", response_model=ToolResponse, status_code=status.HTTP_201_CREATED)
def register_tool(
    agent_id: str,
    version_id: str,
    payload: ToolCreate,
    db: Session = Depends(get_db),
):
    version = AgentService.get_agent_version(db, version_id)
    if not version or version.agent_id != agent_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agent version '{version_id}' not found for agent '{agent_id}'",
        )

    tool = ToolService.create_tool(db, version_id, payload)
    return tool


@router.get("", response_model=list[ToolResponse])
def list_tools(
    agent_id: str,
    version_id: str,
    db: Session = Depends(get_db),
):
    version = AgentService.get_agent_version(db, version_id)
    if not version or version.agent_id != agent_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agent version '{version_id}' not found for agent '{agent_id}'",
        )

    return ToolService.list_tools(db, version_id)


@router.delete("/{tool_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tool(
    agent_id: str,
    version_id: str,
    tool_id: str,
    db: Session = Depends(get_db),
):
    tool = ToolService.get_tool(db, tool_id)
    if not tool or tool.agent_version_id != version_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tool '{tool_id}' not found for version '{version_id}'",
        )

    ToolService.delete_tool(db, tool_id)
    return None
