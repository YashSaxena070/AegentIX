from typing import Optional
from sqlalchemy.orm import Session
from app.core.logging import log_event
from app.db.models.tool import Tool
from app.schemas.tool import ToolCreate


class ToolService:
    @staticmethod
    def create_tool(db: Session, agent_version_id: str, data: ToolCreate) -> Tool:
        tool = Tool(
            agent_version_id=agent_version_id,
            name=data.name,
            description=data.description,
            input_schema=data.input_schema,
            is_destructive=data.is_destructive,
            risk_level=data.risk_level.value if data.risk_level else None,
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
    def delete_tool(db: Session, tool_id: str) -> bool:
        tool = ToolService.get_tool(db, tool_id)
        if not tool:
            return False
        db.delete(tool)
        db.commit()
        return True
