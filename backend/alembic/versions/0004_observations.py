"""Application observations with version attribution and idempotent ingestion."""
import sqlalchemy as sa
from alembic import op

revision = '0004'
down_revision = '0003'
branch_labels = depends_on = None


def upgrade():
    op.create_table('observations',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('agent_id', sa.String(36), sa.ForeignKey('agents.id', ondelete='CASCADE'), nullable=False),
        sa.Column('version_id', sa.String(36), sa.ForeignKey('agent_versions.id', ondelete='CASCADE'), nullable=False),
        sa.Column('event_key', sa.String(64), nullable=False),
        sa.Column('environment', sa.String(20), nullable=False),
        sa.Column('outcome', sa.String(20), nullable=False),
        sa.Column('latency_ms', sa.Integer(), nullable=False), sa.Column('tokens', sa.Integer()),
        sa.Column('message', sa.Text(), nullable=False), sa.Column('issue', sa.Text(), nullable=False),
        sa.Column('test_id', sa.String(36), sa.ForeignKey('test_cases.id', ondelete='SET NULL')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False))
    op.create_index('ix_observation_event', 'observations', ['agent_id','event_key'], unique=True)
    op.create_index('ix_observation_time', 'observations', ['agent_id','created_at'])


def downgrade():
    op.drop_table('observations')
