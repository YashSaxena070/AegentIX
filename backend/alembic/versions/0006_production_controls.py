"""Add production controls without rewriting existing application tables."""
from alembic import op
import sqlalchemy as sa

revision = '0006'
down_revision = '0005'
branch_labels = depends_on = None


def identifier(name='id'):
    return sa.Column(name, sa.String(36), primary_key=True)


def reference(name, target='users', *, primary=False, nullable=False, index=False):
    return sa.Column(name, sa.String(36), sa.ForeignKey(target + '.id', ondelete='CASCADE'),
                     primary_key=primary, nullable=nullable, index=index)


def timestamp(name='created_at', *, index=False, nullable=False):
    return sa.Column(name, sa.DateTime(timezone=True), index=index, nullable=nullable)


def upgrade():
    op.create_table('login_sessions', identifier(), reference('user_id', index=True),
                    sa.Column('token_hash', sa.String(64), nullable=False, unique=True),
                    sa.Column('method', sa.String(16), nullable=False), timestamp(), timestamp('expires_at', index=True))
    op.create_table('account_security', reference('user_id', primary=True),
                    sa.Column('totp_encrypted', sa.Text, nullable=False),
                    sa.Column('last_step', sa.Integer, nullable=False),
                    sa.Column('recovery_hashes', sa.JSON, nullable=False),
                    sa.Column('issuer', sa.String(512)), sa.Column('subject', sa.String(255)))
    op.create_index('ix_security_identity', 'account_security', ['issuer', 'subject'], unique=True)
    op.create_table('auth_challenges', sa.Column('digest', sa.String(64), primary_key=True),
                    reference('user_id', index=True, nullable=True),
                    sa.Column('purpose', sa.String(20), nullable=False),
                    sa.Column('payload', sa.Text, nullable=False), timestamp('expires_at', index=True))
    op.create_table('rate_windows', sa.Column('key', sa.String(64), primary_key=True),
                    sa.Column('events', sa.JSON, nullable=False), timestamp('expires_at', index=True))
    op.create_table('provider_cooldowns', sa.Column('key', sa.String(64), primary_key=True), timestamp('until'))
    op.create_table('ops_events', sa.Column('key', sa.String(100), primary_key=True),
                    sa.Column('message', sa.String(500), nullable=False), timestamp(index=True),
                    timestamp('delivered_at', nullable=True), timestamp('next_attempt'),
                    sa.Column('attempts', sa.Integer, nullable=False))
    op.create_table('organizations', identifier(), sa.Column('name', sa.String(100), nullable=False),
                    reference('owner_id', index=True), timestamp())
    op.create_table('org_members', reference('org_id', 'organizations', primary=True),
                    reference('user_id', primary=True, index=True), sa.Column('role', sa.String(12), nullable=False))
    op.create_table('org_agents', reference('agent_id', 'agents', primary=True),
                    reference('org_id', 'organizations', index=True))
    op.create_table('audit_events', identifier(), sa.Column('actor_id', sa.String(36), nullable=False, index=True),
                    sa.Column('org_id', sa.String(36), index=True), sa.Column('action', sa.String(64), nullable=False),
                    sa.Column('target_id', sa.String(36)), sa.Column('role', sa.String(16)), timestamp(index=True))


def downgrade():
    for name in ('audit_events', 'org_agents', 'org_members', 'organizations', 'ops_events', 'provider_cooldowns',
                 'rate_windows', 'auth_challenges', 'account_security', 'login_sessions'):
        op.drop_table(name)
