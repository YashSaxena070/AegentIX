"""Preserve test definitions and review history, add release controls and trials."""
from alembic import op
import sqlalchemy as sa

revision = '0003'
down_revision = '0002'
branch_labels = depends_on = None


def upgrade():
    for table, name in [('agents', 'release_policy'), ('runs', 'configuration'), ('results', 'test_snapshot'),
                        ('results', 'outcome'), ('test_cases', 'scenario')]:
        op.add_column(table, sa.Column(name, sa.JSON(), nullable=False, server_default=sa.text("'{}'")))
    op.add_column('test_cases', sa.Column('archived', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column('results', sa.Column('attempt', sa.Integer(), nullable=False, server_default='1'))
    op.add_column('runs', sa.Column('repeats', sa.Integer(), nullable=False, server_default='1'))
    op.add_column('runs', sa.Column('inconsistent', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('runs', sa.Column('p95_ms', sa.Integer()))
    op.add_column('runs', sa.Column('heartbeat_at', sa.DateTime(timezone=True)))
    op.create_table('review_events',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('result_id', sa.String(36), sa.ForeignKey('results.id', ondelete='CASCADE'), nullable=False),
        sa.Column('reviewer_id', sa.String(36), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('previous', sa.String(10)), sa.Column('verdict', sa.String(10)),
        sa.Column('note', sa.Text(), nullable=False), sa.Column('created_at', sa.DateTime(timezone=True), nullable=False))
    op.create_index('ix_review_events_result_id', 'review_events', ['result_id'])
    # The best available definition for a legacy result is the one at migration time.
    # Keep its run configuration empty so the UI does not imply full provenance.
    db = op.get_bind()
    tests = sa.table('test_cases', *[sa.column(k) for k in
        ('id', 'title', 'category', 'severity', 'user_message', 'expected_behavior')])
    results = sa.table('results', sa.column('test_id'), sa.column('test_snapshot', sa.JSON()))
    for row in db.execute(sa.select(tests)).mappings():
        snapshot = dict(row)
        test_id = snapshot.pop('id')
        db.execute(results.update().where(results.c.test_id == test_id).values(test_snapshot={**snapshot, 'scenario': {}}))


def downgrade():
    op.drop_table('review_events')
    for table, names in {'results': ['test_snapshot', 'attempt', 'outcome'],
                         'runs': ['configuration', 'repeats', 'inconsistent', 'p95_ms', 'heartbeat_at'],
                         'test_cases': ['archived', 'scenario'], 'agents': ['release_policy']}.items():
        for name in names:
            op.drop_column(table, name)
