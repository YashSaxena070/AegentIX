"""usage, rules, reviews, monitoring

Token metering and cache tables, tool rules, reviewer corrections, cost and
speed numbers, and scheduled runs. Server defaults fill in existing rows.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-13 20:58:12.525390
"""

from alembic import op
import sqlalchemy as sa


revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('llm_cache',
    sa.Column('key', sa.String(length=64), nullable=False),
    sa.Column('response', sa.JSON(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('key')
    )
    op.create_index(op.f('ix_llm_cache_created_at'), 'llm_cache', ['created_at'], unique=False)
    op.create_table('llm_usage',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('user_id', sa.String(length=36), nullable=False),
    sa.Column('agent_id', sa.String(length=36), nullable=True),
    sa.Column('run_id', sa.String(length=36), nullable=True),
    sa.Column('result_id', sa.String(length=36), nullable=True),
    sa.Column('purpose', sa.String(length=30), nullable=False),
    sa.Column('model', sa.String(length=100), nullable=False),
    sa.Column('prompt_tokens', sa.Integer(), nullable=False),
    sa.Column('completion_tokens', sa.Integer(), nullable=False),
    sa.Column('cached', sa.Boolean(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_llm_usage_agent_id'), 'llm_usage', ['agent_id'], unique=False)
    op.create_index(op.f('ix_llm_usage_run_id'), 'llm_usage', ['run_id'], unique=False)
    op.create_index('ix_llm_usage_user_time', 'llm_usage', ['user_id', 'created_at'], unique=False)
    op.add_column('agents', sa.Column('rules', sa.JSON(), nullable=False, server_default=sa.text("'[]'")))
    op.add_column('agents', sa.Column('schedule_hour', sa.Integer(), nullable=True))
    op.add_column('agents', sa.Column('last_scheduled_on', sa.String(length=10), nullable=False, server_default=''))
    op.add_column('agents', sa.Column('alert_webhook_url', sa.Text(), nullable=False, server_default=''))
    op.add_column('results', sa.Column('human_verdict', sa.String(length=10), nullable=True))
    op.add_column('results', sa.Column('human_note', sa.Text(), nullable=False, server_default=''))
    op.add_column('results', sa.Column('reviewed_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('results', sa.Column('agent_ms', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('results', sa.Column('agent_tokens', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('results', sa.Column('eval_tokens', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('runs', sa.Column('trigger', sa.String(length=20), nullable=False, server_default='manual'))
    op.add_column('runs', sa.Column('use_cache', sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column('runs', sa.Column('eval_tokens', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('runs', sa.Column('eval_saved', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('runs', sa.Column('agent_tokens', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('runs', sa.Column('agent_ms_avg', sa.Integer(), nullable=False, server_default='0'))


def downgrade() -> None:
    op.drop_column('runs', 'agent_ms_avg')
    op.drop_column('runs', 'agent_tokens')
    op.drop_column('runs', 'eval_saved')
    op.drop_column('runs', 'eval_tokens')
    op.drop_column('runs', 'use_cache')
    op.drop_column('runs', 'trigger')
    op.drop_column('results', 'eval_tokens')
    op.drop_column('results', 'agent_tokens')
    op.drop_column('results', 'agent_ms')
    op.drop_column('results', 'reviewed_at')
    op.drop_column('results', 'human_note')
    op.drop_column('results', 'human_verdict')
    op.drop_column('agents', 'alert_webhook_url')
    op.drop_column('agents', 'last_scheduled_on')
    op.drop_column('agents', 'schedule_hour')
    op.drop_column('agents', 'rules')
    op.drop_index('ix_llm_usage_user_time', table_name='llm_usage')
    op.drop_index(op.f('ix_llm_usage_run_id'), table_name='llm_usage')
    op.drop_index(op.f('ix_llm_usage_agent_id'), table_name='llm_usage')
    op.drop_table('llm_usage')
    op.drop_index(op.f('ix_llm_cache_created_at'), table_name='llm_cache')
    op.drop_table('llm_cache')
