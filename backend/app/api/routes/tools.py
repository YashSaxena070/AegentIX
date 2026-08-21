from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from app.api.dependencies import get_db
from app.schemas.tool import ToolCreate, ToolUpdate, ToolResponse
from app.services.agent_service import AgentService
from app.services.tool_service import ToolService

# Global Tools Router (/tools)
router = APIRouter(prefix="/tools", tags=["Tools"])

# Legacy / Sub-resource Router (/agents/{agent_id}/versions/{version_id}/tools)
version_tools_router = APIRouter(prefix="/agents/{agent_id}/versions/{version_id}/tools", tags=["Tools"])


# --- Global Tools Endpoints ---


@router.get("", response_model=list[ToolResponse])
def list_all_tools(
    search: Optional[str] = Query(None, description="Search query across name, description, category"),
    category: Optional[str] = Query(None, description="Filter by category"),
    risk_level: Optional[str] = Query(None, description="Filter by risk level"),
    skip: int = 0,
    limit: int = 200,
    db: Session = Depends(get_db),
):
    tools = ToolService.list_all_tools(
        db, search=search, category=category, risk_level=risk_level, skip=skip, limit=limit
    )
    return [
        ToolResponse(
            id=t.id,
            name=t.name,
            description=t.description,
            category=getattr(t, "category", "General") or "General",
            input_schema=t.input_schema or {},
            is_destructive=t.is_destructive,
            risk_level=t.risk_level,
            agent_version_id=t.agent_version_id,
            created_at=t.created_at,
            updated_at=t.updated_at,
            assigned_agent_count=ToolService.get_tool_assigned_agent_count(db, t.id),
        )
        for t in tools
    ]


@router.post("", response_model=ToolResponse, status_code=status.HTTP_201_CREATED)
def create_global_tool(payload: ToolCreate, db: Session = Depends(get_db)):
    tool = ToolService.create_tool(db, agent_version_id=payload.agent_version_id, data=payload)
    return ToolResponse(
        id=tool.id,
        name=tool.name,
        description=tool.description,
        category=getattr(tool, "category", "General") or "General",
        input_schema=tool.input_schema or {},
        is_destructive=tool.is_destructive,
        risk_level=tool.risk_level,
        agent_version_id=tool.agent_version_id,
        created_at=tool.created_at,
        updated_at=tool.updated_at,
        assigned_agent_count=0,
    )


@router.get("/{tool_id}", response_model=ToolResponse)
def get_tool_detail(tool_id: str, db: Session = Depends(get_db)):
    tool = ToolService.get_tool(db, tool_id)
    if not tool:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tool '{tool_id}' not found")

    return ToolResponse(
        id=tool.id,
        name=tool.name,
        description=tool.description,
        category=getattr(tool, "category", "General") or "General",
        input_schema=tool.input_schema or {},
        is_destructive=tool.is_destructive,
        risk_level=tool.risk_level,
        agent_version_id=tool.agent_version_id,
        created_at=tool.created_at,
        updated_at=tool.updated_at,
        assigned_agent_count=ToolService.get_tool_assigned_agent_count(db, tool.id),
    )


@router.put("/{tool_id}", response_model=ToolResponse)
def update_tool_detail(tool_id: str, payload: ToolUpdate, db: Session = Depends(get_db)):
    tool = ToolService.update_tool(db, tool_id, payload)
    if not tool:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tool '{tool_id}' not found")

    return ToolResponse(
        id=tool.id,
        name=tool.name,
        description=tool.description,
        category=getattr(tool, "category", "General") or "General",
        input_schema=tool.input_schema or {},
        is_destructive=tool.is_destructive,
        risk_level=tool.risk_level,
        agent_version_id=tool.agent_version_id,
        created_at=tool.created_at,
        updated_at=tool.updated_at,
        assigned_agent_count=ToolService.get_tool_assigned_agent_count(db, tool.id),
    )


@router.delete("/{tool_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_global_tool(tool_id: str, db: Session = Depends(get_db)):
    deleted = ToolService.delete_tool(db, tool_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tool '{tool_id}' not found")
    return None


# --- Version-scoped Tool Endpoints (Preserved for compatibility) ---


@version_tools_router.post("", response_model=ToolResponse, status_code=status.HTTP_201_CREATED)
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
    # Also associate in agent_tools
    AgentService.add_tools_to_agent(db, agent_id, [tool.id])

    return ToolResponse(
        id=tool.id,
        name=tool.name,
        description=tool.description,
        category=getattr(tool, "category", "General") or "General",
        input_schema=tool.input_schema or {},
        is_destructive=tool.is_destructive,
        risk_level=tool.risk_level,
        agent_version_id=tool.agent_version_id,
        created_at=tool.created_at,
        updated_at=tool.updated_at,
        assigned_agent_count=1,
    )


@version_tools_router.get("", response_model=list[ToolResponse])
def list_version_tools(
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

    tools = ToolService.list_tools(db, version_id)
    return [
        ToolResponse(
            id=t.id,
            name=t.name,
            description=t.description,
            category=getattr(t, "category", "General") or "General",
            input_schema=t.input_schema or {},
            is_destructive=t.is_destructive,
            risk_level=t.risk_level,
            agent_version_id=t.agent_version_id,
            created_at=t.created_at,
            updated_at=t.updated_at,
            assigned_agent_count=ToolService.get_tool_assigned_agent_count(db, t.id),
        )
        for t in tools
    ]


@version_tools_router.delete("/{tool_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_version_tool(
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
