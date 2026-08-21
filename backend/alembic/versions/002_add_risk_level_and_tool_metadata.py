"""Add risk_level to tools and tool_metadata to execution_traces

Revision ID: 002_add_risk_level_and_tool_metadata
Revises: 001_initial_schema
Create Date: 2026-08-21 16:30:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '002_tool_risk_level'
down_revision: Union[str, None] = '001_initial_schema'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Add risk_level column to tools with default 'UNKNOWN'
    op.add_column(
        'tools',
        sa.Column('risk_level', sa.String(length=50), nullable=False, server_default='UNKNOWN')
    )

    # 2. Add tool_metadata column to execution_traces
    op.add_column(
        'execution_traces',
        sa.Column('tool_metadata', sa.JSON(), nullable=True)
    )

    # 3. Backfill existing tools based on is_destructive flag
    op.execute(
        "UPDATE tools SET risk_level = CASE WHEN is_destructive = TRUE THEN 'DESTRUCTIVE' ELSE 'READ_ONLY' END WHERE risk_level = 'UNKNOWN'"
    )


def downgrade() -> None:
    op.drop_column('execution_traces', 'tool_metadata')
    op.drop_column('tools', 'risk_level')
