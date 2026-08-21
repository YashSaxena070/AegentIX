from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import or_
from app.core.logging import log_event
from app.db.models.tool import Tool, ToolRiskLevel
from app.db.models.agent import AgentTool, AgentVersion
from app.schemas.tool import ToolCreate, ToolUpdate


class ToolService:
    @staticmethod
    def create_tool(db: Session, agent_version_id: Optional[str], data: ToolCreate) -> Tool:
        risk_lvl = data.risk_level.value if data.risk_level else ToolRiskLevel.UNKNOWN.value
        tool = Tool(
            agent_version_id=agent_version_id or data.agent_version_id,
            name=data.name.strip(),
            description=data.description.strip(),
            category=data.category.strip() if data.category else "General",
            input_schema=data.input_schema or {},
            is_destructive=data.is_destructive,
            risk_level=risk_lvl,
        )
        db.add(tool)
        db.commit()
        db.refresh(tool)
        log_event(
            "tool_registered",
            tool_id=tool.id,
            agent_version_id=agent_version_id,
            name=tool.name,
            is_destructive=tool.is_destructive,
            risk_level=tool.risk_level,
        )
        return tool

    @staticmethod
    def get_tool(db: Session, tool_id: str) -> Optional[Tool]:
        return db.query(Tool).filter(Tool.id == tool_id).first()

    @staticmethod
    def list_tools(db: Session, agent_version_id: str) -> list[Tool]:
        return (
            db.query(Tool)
            .filter(Tool.agent_version_id == agent_version_id)
            .order_by(Tool.created_at.asc())
            .all()
        )

    @staticmethod
    def list_all_tools(
        db: Session,
        search: Optional[str] = None,
        category: Optional[str] = None,
        risk_level: Optional[str] = None,
        skip: int = 0,
        limit: int = 200,
    ) -> list[Tool]:
        query = db.query(Tool)
        if search:
            s = f"%{search.strip()}%"
            query = query.filter(or_(Tool.name.ilike(s), Tool.description.ilike(s), Tool.category.ilike(s)))
        if category and category.lower() != "all":
            query = query.filter(Tool.category.ilike(category.strip()))
        if risk_level and risk_level.lower() != "all":
            query = query.filter(Tool.risk_level == risk_level.upper().strip())

        return query.order_by(Tool.name.asc()).offset(skip).limit(limit).all()

    @staticmethod
    def update_tool(db: Session, tool_id: str, data: ToolUpdate) -> Optional[Tool]:
        tool = ToolService.get_tool(db, tool_id)
        if not tool:
            return None

        if data.name is not None:
            tool.name = data.name.strip()
        if data.description is not None:
            tool.description = data.description.strip()
        if data.category is not None:
            tool.category = data.category.strip()
        if data.input_schema is not None:
            tool.input_schema = data.input_schema
        if data.is_destructive is not None:
            tool.is_destructive = data.is_destructive
        if data.risk_level is not None:
            tool.risk_level = data.risk_level.value if hasattr(data.risk_level, "value") else str(data.risk_level)

        db.commit()
        db.refresh(tool)
        log_event("tool_updated", tool_id=tool.id, name=tool.name)
        return tool

    @staticmethod
    def delete_tool(db: Session, tool_id: str) -> bool:
        tool = ToolService.get_tool(db, tool_id)
        if not tool:
            return False
        db.delete(tool)
        db.commit()
        log_event("tool_deleted", tool_id=tool_id)
        return True

    @staticmethod
    def get_tool_assigned_agent_count(db: Session, tool_id: str) -> int:
        # Count agents in agent_tools
        agent_tool_count = db.query(AgentTool.agent_id).filter(AgentTool.tool_id == tool_id).distinct().count()

        # Count agents via version association
        version_agent_count = (
            db.query(AgentVersion.agent_id)
            .join(Tool, Tool.agent_version_id == AgentVersion.id)
            .filter(Tool.id == tool_id)
            .distinct()
            .count()
        )

        return max(agent_tool_count, version_agent_count)
