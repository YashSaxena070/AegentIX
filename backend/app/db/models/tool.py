import uuid
import enum
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Boolean, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship
from app.db.database import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class ToolRiskLevel(str, enum.Enum):
    READ_ONLY = "READ_ONLY"
    MUTATING = "MUTATING"
    DESTRUCTIVE = "DESTRUCTIVE"
    UNKNOWN = "UNKNOWN"


class Tool(Base):
    __tablename__ = "tools"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    agent_version_id = Column(String(36), ForeignKey("agent_versions.id", ondelete="CASCADE"), nullable=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(100), default="General", nullable=False)
    input_schema = Column(JSON, nullable=False, default=dict)
    is_destructive = Column(Boolean, default=False, nullable=False)
    risk_level = Column(String(50), default=ToolRiskLevel.UNKNOWN.value, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    agent_version = relationship("AgentVersion", back_populates="tools")
    agent_tools = relationship("AgentTool", back_populates="tool", cascade="all, delete-orphan")

    def __init__(self, **kwargs):
        # Synchronize risk_level and is_destructive for seamless backward compatibility
        if "risk_level" in kwargs and kwargs["risk_level"]:
            rl = kwargs["risk_level"]
            rl_str = rl.value if hasattr(rl, "value") else str(rl)
            kwargs["risk_level"] = rl_str
            if "is_destructive" not in kwargs:
                kwargs["is_destructive"] = (rl_str == ToolRiskLevel.DESTRUCTIVE.value)
        elif kwargs.get("is_destructive", False):
            kwargs["risk_level"] = ToolRiskLevel.DESTRUCTIVE.value
        elif "risk_level" not in kwargs:
            kwargs["risk_level"] = ToolRiskLevel.READ_ONLY.value if kwargs.get("is_destructive") is False and "is_destructive" in kwargs else ToolRiskLevel.UNKNOWN.value

        if "category" not in kwargs or not kwargs["category"]:
            kwargs["category"] = "General"

        super().__init__(**kwargs)
