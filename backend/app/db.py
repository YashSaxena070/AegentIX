from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import settings

engine = create_engine(settings.DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


if engine.dialect.name == 'postgresql':
    @event.listens_for(engine, 'connect')
    def use_utc(connection, _):
        # psycopg reads timestamptz in the server's timezone. Keep returned dates and
        # daily usage boundaries consistent with the UTC values on newly created rows.
        if connection.info.parameter_status('TimeZone') not in ('UTC', 'Etc/UTC'):
            with connection.cursor() as cursor:
                cursor.execute("SET TIME ZONE 'UTC'")
            connection.commit()


if engine.dialect.name == 'sqlite':
    @event.listens_for(engine, 'connect')
    def enable_foreign_keys(connection, _):
        # Respect the same cascade and SET NULL behavior as PostgreSQL in development.
        connection.execute('PRAGMA foreign_keys=ON')


class Base(DeclarativeBase):
    pass


def get_db():
    """FastAPI dependency: one database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
