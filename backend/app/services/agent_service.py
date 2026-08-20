from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.core.logging import log_event
from app.db.models.agent import Agent, AgentVersion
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
