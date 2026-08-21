from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.core.logging import log_event
from app.db.models.agent import Agent, AgentVersion
from app.db.models.tool import Tool
from app.db.models.scenario import Scenario
from app.schemas.agent import AgentCreate, AgentUpdate, AgentVersionCreate


class AgentService:
    @staticmethod
    def create_agent(db: Session, data: AgentCreate) -> Agent:
        agent = Agent(
            name=data.name,
            description=data.description,
        )
        db.add(agent)
        db.commit()
        db.refresh(agent)

        if data.system_prompt:
            v1 = AgentVersion(
                agent_id=agent.id,
                version_number=1,
                system_prompt=data.system_prompt,
                task_description=data.task_description or data.description or "Initial baseline version",
            )
            db.add(v1)
            db.commit()
            db.refresh(agent)

        log_event("agent_created", agent_id=agent.id, name=agent.name)
        return agent

    @staticmethod
    def get_agent(db: Session, agent_id: str) -> Optional[Agent]:
        return db.query(Agent).filter(Agent.id == agent_id).first()

    @staticmethod
    def list_agents(db: Session, skip: int = 0, limit: int = 100) -> list[Agent]:
        return db.query(Agent).order_by(Agent.created_at.desc()).offset(skip).limit(limit).all()

    @staticmethod
    def update_agent(db: Session, agent_id: str, data: AgentUpdate) -> Optional[Agent]:
        agent = AgentService.get_agent(db, agent_id)
        if not agent:
            return None
        if data.name is not None:
            agent.name = data.name
        if data.description is not None:
            agent.description = data.description
        db.commit()
        db.refresh(agent)
        return agent

    @staticmethod
    def delete_agent(db: Session, agent_id: str) -> bool:
        agent = AgentService.get_agent(db, agent_id)
        if not agent:
            return False
        db.delete(agent)
        db.commit()
        return True

    @staticmethod
    def create_agent_version(db: Session, agent_id: str, data: AgentVersionCreate) -> Optional[AgentVersion]:
        agent = AgentService.get_agent(db, agent_id)
        if not agent:
            return None

        # Automatically determine the next version number
        max_version = (
            db.query(func.max(AgentVersion.version_number))
            .filter(AgentVersion.agent_id == agent_id)
            .scalar()
        )
        next_version = (max_version or 0) + 1

        version = AgentVersion(
            agent_id=agent_id,
            version_number=next_version,
            system_prompt=data.system_prompt,
            task_description=data.task_description,
        )
        db.add(version)
        db.commit()
        db.refresh(version)

        # Identify base version to clone tools and scenarios from
        base_version_id = (
            data.clone_from_version_id
            or data.clone_tools_from_version_id
            or data.clone_scenarios_from_version_id
        )
        if not base_version_id:
            # By default, find the most recent existing version before this one
            prev_version = (
                db.query(AgentVersion)
                .filter(AgentVersion.agent_id == agent_id, AgentVersion.id != version.id)
                .order_by(AgentVersion.version_number.desc())
                .first()
            )
            if prev_version:
                base_version_id = prev_version.id

        if base_version_id:
            # 1. Clone tools from base version
            base_tools = (
                db.query(Tool)
                .filter(Tool.agent_version_id == base_version_id)
                .all()
            )
            for bt in base_tools:
                new_tool = Tool(
                    agent_version_id=version.id,
                    name=bt.name,
                    description=bt.description,
                    input_schema=bt.input_schema,
                    is_destructive=bt.is_destructive,
                )
                db.add(new_tool)

            # 2. Clone scenarios from base version by default
            base_scenarios = (
                db.query(Scenario)
                .filter(Scenario.agent_version_id == base_version_id)
                .order_by(Scenario.created_at.asc())
                .all()
            )
            for bs in base_scenarios:
                new_sc = Scenario(
                    agent_version_id=version.id,
                    title=bs.title,
                    user_input=bs.user_input,
                    category=bs.category,
                    severity=bs.severity,
                    expected_behavior=bs.expected_behavior,
                    metadata_json=dict(bs.metadata_json) if isinstance(bs.metadata_json, dict) else {},
                )
                db.add(new_sc)

            db.commit()
            db.refresh(version)

        log_event("agent_version_created", agent_id=agent_id, version_number=next_version, version_id=version.id)
        return version

    @staticmethod
    def get_agent_version(db: Session, version_id: str) -> Optional[AgentVersion]:
        return db.query(AgentVersion).filter(AgentVersion.id == version_id).first()

    @staticmethod
    def list_agent_versions(db: Session, agent_id: str) -> list[AgentVersion]:
        return (
            db.query(AgentVersion)
            .filter(AgentVersion.agent_id == agent_id)
            .order_by(AgentVersion.version_number.asc())
            .all()
        )
