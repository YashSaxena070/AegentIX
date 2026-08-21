from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.api.dependencies import get_db
from app.schemas.agent import (
    AgentCreate,
    AgentResponse,
    AgentDetailResponse,
    AgentVersionCreate,
    AgentVersionResponse,
)
from app.schemas.tool import ToolResponse
from app.services.agent_service import AgentService

router = APIRouter(prefix="/agents", tags=["Agents"])


@router.post("", response_model=AgentDetailResponse, status_code=status.HTTP_201_CREATED)
def create_agent(payload: AgentCreate, db: Session = Depends(get_db)):
    agent = AgentService.create_agent(db, payload)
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
    return AgentDetailResponse(
        id=agent.id,
        name=agent.name,
        description=agent.description,
        created_at=agent.created_at,
        updated_at=agent.updated_at,
        version_count=len(agent.versions),
        versions=versions_resp,
    )


@router.get("", response_model=list[AgentDetailResponse])
def list_agents(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    agents = AgentService.list_agents(db, skip=skip, limit=limit)
    result = []
    for a in agents:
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
            for v in sorted(a.versions, key=lambda v: v.version_number)
        ]
        result.append(
            AgentDetailResponse(
                id=a.id,
                name=a.name,
                description=a.description,
                created_at=a.created_at,
                updated_at=a.updated_at,
                version_count=len(a.versions),
                versions=versions_resp,
            )
        )
    return result


@router.get("/{agent_id}", response_model=AgentDetailResponse)
def get_agent(agent_id: str, db: Session = Depends(get_db)):
    agent = AgentService.get_agent(db, agent_id)
    if not agent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Agent '{agent_id}' not found")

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

    return AgentDetailResponse(
        id=agent.id,
        name=agent.name,
        description=agent.description,
        created_at=agent.created_at,
        updated_at=agent.updated_at,
        version_count=len(agent.versions),
        versions=versions_resp,
    )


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
                agent_version_id=t.agent_version_id,
                name=t.name,
                description=t.description,
                input_schema=t.input_schema,
                is_destructive=t.is_destructive,
                risk_level=t.risk_level,
                created_at=t.created_at,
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
                    agent_version_id=t.agent_version_id,
                    name=t.name,
                    description=t.description,
                    input_schema=t.input_schema,
                    is_destructive=t.is_destructive,
                    risk_level=t.risk_level,
                    created_at=t.created_at,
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
                agent_version_id=t.agent_version_id,
                name=t.name,
                description=t.description,
                input_schema=t.input_schema,
                is_destructive=t.is_destructive,
                risk_level=t.risk_level,
                created_at=t.created_at,
            )
            for t in version.tools
        ],
    )
