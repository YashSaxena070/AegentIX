from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker
from app.core.config import settings

# Configure connect_args for SQLite if needed (check_same_thread=False)
connect_args = {}
if settings.DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(
    settings.DATABASE_URL,
    connect_args=connect_args,
    echo=False,
    future=True,
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
    future=True,
)

Base = declarative_base()


def init_db():
    """Initializes tables and applies schema evolutions idempotently."""
    Base.metadata.create_all(bind=engine)
    try:
        with engine.begin() as conn:
            dialect = engine.dialect.name
            if dialect == "postgresql":
                conn.execute(text("ALTER TABLE agents ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'active';"))
                conn.execute(text("ALTER TABLE tools ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'General';"))
                conn.execute(text("ALTER TABLE tools ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();"))
                conn.execute(text("ALTER TABLE tools ALTER COLUMN agent_version_id DROP NOT NULL;"))
                conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS agent_tools (
                        id VARCHAR(36) PRIMARY KEY,
                        agent_id VARCHAR(36) NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
                        tool_id VARCHAR(36) NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
                        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                        CONSTRAINT uq_agent_tool UNIQUE (agent_id, tool_id)
                    );
                """))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_agent_tools_agent_id ON agent_tools(agent_id);"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_agent_tools_tool_id ON agent_tools(tool_id);"))
            elif dialect == "sqlite":
                for stmt in [
                    "ALTER TABLE agents ADD COLUMN status VARCHAR(50) DEFAULT 'active';",
                    "ALTER TABLE tools ADD COLUMN category VARCHAR(100) DEFAULT 'General';",
                    "ALTER TABLE tools ADD COLUMN updated_at DATETIME;",
                ]:
                    try:
                        conn.execute(text(stmt))
                    except Exception:
                        pass
    except Exception as e:
        # Avoid crashing if tables/columns are already up to date
        pass


def get_db():
    """Dependency for obtaining database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
