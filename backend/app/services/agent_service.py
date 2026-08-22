from typing import Optional, List
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func
from app.core.logging import log_event
from app.db.models.agent import Agent, AgentVersion, AgentTool
from app.db.models.tool import Tool
from app.db.models.scenario import Scenario
from app.db.models.evaluation import EvaluationRun, Execution
from app.schemas.agent import AgentCreate, AgentUpdate, AgentVersionCreate


class AgentService:
    @staticmethod
    def create_agent(db: Session, data: AgentCreate) -> Agent:
        agent = Agent(
            name=data.name,
            description=data.description,
            status=data.status or "active",
        )
        db.add(agent)
        db.commit()
        db.refresh(agent)

        if data.system_prompt:
            v1 = AgentVersion(
                agent_id=agent.id,
                version_number=1,
                system_prompt=data.system_prompt.strip(),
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
            agent.name = data.name.strip()
        if data.description is not None:
            agent.description = data.description.strip() if data.description else None
        if data.status is not None:
            agent.status = data.status.strip()

        # If system_prompt or task_description is updated, propagate to current/latest version or create v1
        if data.system_prompt is not None or data.task_description is not None:
            latest_version = (
                db.query(AgentVersion)
                .filter(AgentVersion.agent_id == agent.id)
                .order_by(AgentVersion.version_number.desc())
                .first()
            )
            if latest_version:
                if data.system_prompt is not None:
                    latest_version.system_prompt = data.system_prompt.strip()
                if data.task_description is not None:
                    latest_version.task_description = data.task_description.strip()
            elif data.system_prompt:
                v1 = AgentVersion(
                    agent_id=agent.id,
                    version_number=1,
                    system_prompt=data.system_prompt.strip(),
                    task_description=(data.task_description.strip() if data.task_description else agent.description or "Baseline version"),
                )
                db.add(v1)

        db.commit()
        db.refresh(agent)
        log_event("agent_updated", agent_id=agent.id, name=agent.name)
        return agent

    @staticmethod
    def delete_agent(db: Session, agent_id: str) -> bool:
        agent = AgentService.get_agent(db, agent_id)
        if not agent:
            return False
        db.delete(agent)
        db.commit()
        log_event("agent_deleted", agent_id=agent_id)
        return True

    @staticmethod
    def get_agent_tools(db: Session, agent_id: str) -> list[Tool]:
        """
        Retrieves all tools assigned to this agent:
        1. Explicitly assigned via `agent_tools` table
        2. Associated with any versions of this agent
        Returns deduplicated list of Tool models.
        """
        # 1. Tools via agent_tools table
        assigned_tools = (
            db.query(Tool)
            .join(AgentTool, Tool.id == AgentTool.tool_id)
            .filter(AgentTool.agent_id == agent_id)
            .all()
        )

        # 2. Tools via agent_versions
        version_tools = (
            db.query(Tool)
            .join(AgentVersion, Tool.agent_version_id == AgentVersion.id)
            .filter(AgentVersion.agent_id == agent_id)
            .all()
        )

        # Merge & deduplicate by tool ID / name
        seen_ids = set()
        unique_tools: list[Tool] = []
        for t in assigned_tools + version_tools:
            if t.id not in seen_ids:
                seen_ids.add(t.id)
                unique_tools.append(t)

        return sorted(unique_tools, key=lambda x: x.name.lower())

    @staticmethod
    def add_tools_to_agent(db: Session, agent_id: str, tool_ids: list[str]) -> list[Tool]:
        """
        Assigns multiple tools to an agent via `agent_tools` table.
        Prevents duplicate associations.
        """
        agent = AgentService.get_agent(db, agent_id)
        if not agent:
            return []

        for tid in tool_ids:
            tool = db.query(Tool).filter(Tool.id == tid).first()
            if not tool:
                continue

            # Check if association already exists
            existing = (
                db.query(AgentTool)
                .filter(AgentTool.agent_id == agent_id, AgentTool.tool_id == tid)
                .first()
            )
            if not existing:
                assoc = AgentTool(agent_id=agent_id, tool_id=tid)
                db.add(assoc)

        db.commit()
        return AgentService.get_agent_tools(db, agent_id)

    @staticmethod
    def remove_tool_from_agent(db: Session, agent_id: str, tool_id: str) -> bool:
        """
        Removes tool assignment from this agent.
        Does NOT delete the tool from the database.
        """
        # 1. Remove from agent_tools
        deleted_count = (
            db.query(AgentTool)
            .filter(AgentTool.agent_id == agent_id, AgentTool.tool_id == tool_id)
            .delete(synchronize_session=False)
        )

        # 2. If tool is attached via agent_version_id, make agent_version_id null or preserve
        version_ids = [
            v.id for v in db.query(AgentVersion.id).filter(AgentVersion.agent_id == agent_id).all()
        ]
        if version_ids:
            db.query(Tool).filter(
                Tool.id == tool_id, Tool.agent_version_id.in_(version_ids)
            ).update({"agent_version_id": None}, synchronize_session=False)

        db.commit()
        return True

    @staticmethod
    def get_agent_tool_count(db: Session, agent_id: str) -> int:
        return len(AgentService.get_agent_tools(db, agent_id))

    @staticmethod
    def get_agent_execution_count(db: Session, agent_id: str) -> int:
        return (
            db.query(Execution)
            .join(EvaluationRun, Execution.evaluation_run_id == EvaluationRun.id)
            .join(AgentVersion, EvaluationRun.agent_version_id == AgentVersion.id)
            .filter(AgentVersion.agent_id == agent_id)
            .count()
        )

    @staticmethod
    def get_agent_executions(db: Session, agent_id: str, skip: int = 0, limit: int = 100) -> list[Execution]:
        return (
            db.query(Execution)
            .join(EvaluationRun, Execution.evaluation_run_id == EvaluationRun.id)
            .join(AgentVersion, EvaluationRun.agent_version_id == AgentVersion.id)
            .filter(AgentVersion.agent_id == agent_id)
            .options(joinedload(Execution.scenario), joinedload(Execution.traces))
            .order_by(Execution.created_at.desc())
            .offset(skip)
            .limit(limit)
            .all()
        )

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
                    category=bt.category or "General",
                    input_schema=bt.input_schema,
                    is_destructive=bt.is_destructive,
                    risk_level=bt.risk_level,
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
