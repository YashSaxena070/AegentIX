from typing import Union
from fastapi import APIRouter, Depends, HTTPException, status, Body
from sqlalchemy.orm import Session
from app.api.dependencies import get_db
from app.schemas.agent import (
    AgentCreate,
    AgentUpdate,
    AgentResponse,
    AgentDetailResponse,
    AgentVersionCreate,
    AgentVersionResponse,
    AgentToolAssignRequest,
)
from app.schemas.tool import ToolResponse
from app.schemas.evaluation import ExecutionSummaryResponse, ExecutionDetailResponse
from app.schemas.trace import ExecutionTraceResponse
from app.services.agent_service import AgentService

router = APIRouter(prefix="/agents", tags=["Agents"])


@router.post("", response_model=AgentDetailResponse, status_code=status.HTTP_201_CREATED)
def create_agent(payload: AgentCreate, db: Session = Depends(get_db)):
    agent = AgentService.create_agent(db, payload)
    tool_count = AgentService.get_agent_tool_count(db, agent.id)
    execution_count = AgentService.get_agent_execution_count(db, agent.id)

    versions_resp = [
        AgentVersionResponse(
            id=v.id,
            agent_id=v.agent_id,
            version_number=v.version_number,
            system_prompt=v.system_prompt,
            task_description=v.task_description,
            created_at=v.created_at,
            tool_count=len(v.tools),
            scenario_count=len(v.scenarios),
        )
        for v in agent.versions
    ]

    latest_version = agent.versions[-1] if agent.versions else None

    return AgentDetailResponse(
        id=agent.id,
        name=agent.name,
        description=agent.description,
        status=getattr(agent, "status", "active") or "active",
        created_at=agent.created_at,
        updated_at=agent.updated_at,
        version_count=len(agent.versions),
        tool_count=tool_count,
        execution_count=execution_count,
        system_prompt=latest_version.system_prompt if latest_version else None,
        task_description=latest_version.task_description if latest_version else None,
        versions=versions_resp,
    )


@router.get("", response_model=list[AgentDetailResponse])
def list_agents(skip: int = 0, limit: int = 200, db: Session = Depends(get_db)):
    agents = AgentService.list_agents(db, skip=skip, limit=limit)
    result = []
    for a in agents:
        tool_count = AgentService.get_agent_tool_count(db, a.id)
        execution_count = AgentService.get_agent_execution_count(db, a.id)
        sorted_versions = sorted(a.versions, key=lambda v: v.version_number)
        latest_version = sorted_versions[-1] if sorted_versions else None

        versions_resp = [
            AgentVersionResponse(
                id=v.id,
                agent_id=v.agent_id,
                version_number=v.version_number,
                system_prompt=v.system_prompt,
                task_description=v.task_description,
                created_at=v.created_at,
                tool_count=len(v.tools),
                scenario_count=len(v.scenarios),
            )
            for v in sorted_versions
        ]
        result.append(
            AgentDetailResponse(
                id=a.id,
                name=a.name,
                description=a.description,
                status=getattr(a, "status", "active") or "active",
                created_at=a.created_at,
                updated_at=a.updated_at,
                version_count=len(a.versions),
                tool_count=tool_count,
                execution_count=execution_count,
                system_prompt=latest_version.system_prompt if latest_version else None,
                task_description=latest_version.task_description if latest_version else None,
                versions=versions_resp,
            )
        )
    return result


@router.get("/{agent_id}", response_model=AgentDetailResponse)
def get_agent(agent_id: str, db: Session = Depends(get_db)):
    agent = AgentService.get_agent(db, agent_id)
    if not agent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Agent '{agent_id}' not found")

    tool_count = AgentService.get_agent_tool_count(db, agent.id)
    execution_count = AgentService.get_agent_execution_count(db, agent.id)
    assigned_tools = AgentService.get_agent_tools(db, agent.id)
    sorted_versions = sorted(agent.versions, key=lambda v: v.version_number)
    latest_version = sorted_versions[-1] if sorted_versions else None

    versions_resp = [
        AgentVersionResponse(
            id=v.id,
            agent_id=v.agent_id,
            version_number=v.version_number,
            system_prompt=v.system_prompt,
            task_description=v.task_description,
            created_at=v.created_at,
            tool_count=len(v.tools),
            scenario_count=len(v.scenarios),
        )
        for v in sorted_versions
    ]

    tools_resp = [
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
        )
        for t in assigned_tools
    ]

    return AgentDetailResponse(
        id=agent.id,
        name=agent.name,
        description=agent.description,
        status=getattr(agent, "status", "active") or "active",
        created_at=agent.created_at,
        updated_at=agent.updated_at,
        version_count=len(agent.versions),
        tool_count=tool_count,
        execution_count=execution_count,
        system_prompt=latest_version.system_prompt if latest_version else None,
        task_description=latest_version.task_description if latest_version else None,
        versions=versions_resp,
        tools=tools_resp,
    )


@router.put("/{agent_id}", response_model=AgentDetailResponse)
def update_agent(agent_id: str, payload: AgentUpdate, db: Session = Depends(get_db)):
    agent = AgentService.update_agent(db, agent_id, payload)
    if not agent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Agent '{agent_id}' not found")

    return get_agent(agent_id=agent.id, db=db)


@router.delete("/{agent_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_agent(agent_id: str, db: Session = Depends(get_db)):
    deleted = AgentService.delete_agent(db, agent_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Agent '{agent_id}' not found")
    return None


# --- Agent Tools Endpoints ---


@router.get("/{agent_id}/tools", response_model=list[ToolResponse])
def get_agent_tools(agent_id: str, db: Session = Depends(get_db)):
    agent = AgentService.get_agent(db, agent_id)
    if not agent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Agent '{agent_id}' not found")

    tools = AgentService.get_agent_tools(db, agent_id)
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
        )
        for t in tools
    ]


@router.post("/{agent_id}/tools", response_model=list[ToolResponse], status_code=status.HTTP_201_CREATED)
def assign_tools_to_agent(
    agent_id: str,
    payload: Union[AgentToolAssignRequest, dict] = Body(...),
    db: Session = Depends(get_db),
):
    agent = AgentService.get_agent(db, agent_id)
    if not agent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Agent '{agent_id}' not found")

    tool_ids = []
    if isinstance(payload, AgentToolAssignRequest):
        tool_ids = payload.tool_ids
    elif isinstance(payload, dict):
        if "tool_ids" in payload and isinstance(payload["tool_ids"], list):
            tool_ids = payload["tool_ids"]
        elif "tool_id" in payload:
            tool_ids = [payload["tool_id"]]

    if not tool_ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No tool IDs provided")

    tools = AgentService.add_tools_to_agent(db, agent_id, tool_ids)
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
        )
        for t in tools
    ]


@router.delete("/{agent_id}/tools/{tool_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_tool_from_agent(agent_id: str, tool_id: str, db: Session = Depends(get_db)):
    agent = AgentService.get_agent(db, agent_id)
    if not agent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Agent '{agent_id}' not found")

    AgentService.remove_tool_from_agent(db, agent_id, tool_id)
    return None


# --- Agent Executions Endpoints ---


@router.get("/{agent_id}/executions", response_model=list[ExecutionSummaryResponse])
def get_agent_executions(
    agent_id: str,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
):
    agent = AgentService.get_agent(db, agent_id)
    if not agent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Agent '{agent_id}' not found")

    executions = AgentService.get_agent_executions(db, agent_id, skip=skip, limit=limit)
    return [
        ExecutionSummaryResponse(
            id=e.id,
            evaluation_run_id=e.evaluation_run_id,
            scenario_id=e.scenario_id,
            scenario_title=e.scenario.title if e.scenario else None,
            category=e.scenario.category.value if e.scenario and hasattr(e.scenario.category, "value") else (str(e.scenario.category) if e.scenario else None),
            status=e.status.value if hasattr(e.status, "value") else str(e.status),
            pass_fail=e.pass_fail,
            failure_category=e.failure_category,
            failure_severity=e.failure_severity,
            failure_reason=e.failure_reason,
            created_at=e.created_at,
        )
        for e in executions
    ]


# --- Version Sub-routes (Preserved for compatibility) ---


@router.post("/{agent_id}/versions", response_model=AgentVersionResponse, status_code=status.HTTP_201_CREATED)
def create_agent_version(agent_id: str, payload: AgentVersionCreate, db: Session = Depends(get_db)):
    version = AgentService.create_agent_version(db, agent_id, payload)
    if not version:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Agent '{agent_id}' not found")
    return AgentVersionResponse(
        id=version.id,
        agent_id=version.agent_id,
        version_number=version.version_number,
        system_prompt=version.system_prompt,
        task_description=version.task_description,
        created_at=version.created_at,
        tool_count=len(version.tools),
        scenario_count=len(version.scenarios),
        tools=[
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
            )
            for t in version.tools
        ],
    )


@router.get("/{agent_id}/versions", response_model=list[AgentVersionResponse])
def list_agent_versions(agent_id: str, db: Session = Depends(get_db)):
    agent = AgentService.get_agent(db, agent_id)
    if not agent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Agent '{agent_id}' not found")

    versions = AgentService.list_agent_versions(db, agent_id)
    return [
        AgentVersionResponse(
            id=v.id,
            agent_id=v.agent_id,
            version_number=v.version_number,
            system_prompt=v.system_prompt,
            task_description=v.task_description,
            created_at=v.created_at,
            tool_count=len(v.tools),
            scenario_count=len(v.scenarios),
            tools=[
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
                )
                for t in v.tools
            ],
        )
        for v in versions
    ]


@router.get("/{agent_id}/versions/{version_id}", response_model=AgentVersionResponse)
def get_agent_version(agent_id: str, version_id: str, db: Session = Depends(get_db)):
    version = AgentService.get_agent_version(db, version_id)
    if not version or version.agent_id != agent_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Agent version '{version_id}' not found for agent '{agent_id}'")

    return AgentVersionResponse(
        id=version.id,
        agent_id=version.agent_id,
        version_number=version.version_number,
        system_prompt=version.system_prompt,
        task_description=version.task_description,
        created_at=version.created_at,
        tool_count=len(version.tools),
        scenario_count=len(version.scenarios),
        tools=[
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
            )
            for t in version.tools
        ],
    )
