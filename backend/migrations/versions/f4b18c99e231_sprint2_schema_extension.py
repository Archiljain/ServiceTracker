"""sprint2_schema_extension

Revision ID: f4b18c99e231
Revises: ec335c95f130
Create Date: 2026-11-29 20:35:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
import app.core.database


# revision identifiers, used by Alembic.
revision: str = 'f4b18c99e231'
down_revision: Union[str, None] = 'ec335c95f130'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == 'postgresql'

    # -------------------------------------------------------------------------
    # 0. PostgreSQL Enum Type Handling
    # -------------------------------------------------------------------------
    # Create ONLY new Sprint 2 enums if on PostgreSQL.
    # The 'service_request_status' enum was already created in Sprint 1 (ec335c95f130)
    # and MUST be reused with create_type=False to avoid DuplicateObject error.
    if is_postgres:
        postgresql.ENUM('individual', 'business', name='customer_type').create(bind, checkfirst=True)
        postgresql.ENUM('normal', 'high', 'urgent', name='service_request_urgency').create(bind, checkfirst=True)

    # Column type references configured with create_type=False for PostgreSQL
    customer_type_col = (
        postgresql.ENUM('individual', 'business', name='customer_type', create_type=False)
        if is_postgres else
        sa.Enum('individual', 'business', name='customer_type')
    )

    urgency_col = (
        postgresql.ENUM('normal', 'high', 'urgent', name='service_request_urgency', create_type=False)
        if is_postgres else
        sa.Enum('normal', 'high', 'urgent', name='service_request_urgency')
    )

    status_col = (
        postgresql.ENUM(
            'received', 'diagnosing', 'estimated', 'approved', 'repairing',
            'waiting_parts', 'testing', 'ready_for_delivery', 'delivered', 'cancelled',
            name='service_request_status',
            create_type=False
        )
        if is_postgres else
        sa.Enum(
            'received', 'diagnosing', 'estimated', 'approved', 'repairing',
            'waiting_parts', 'testing', 'ready_for_delivery', 'delivered', 'cancelled',
            name='service_request_status'
        )
    )

    # -------------------------------------------------------------------------
    # 1. Customer Extensions
    # -------------------------------------------------------------------------
    with op.batch_alter_table('customers', schema=None) as batch_op:
        batch_op.add_column(sa.Column('company_name', sa.String(length=255), nullable=True))
        batch_op.add_column(sa.Column(
            'customer_type',
            customer_type_col,
            server_default='individual',
            nullable=False
        ))

    # -------------------------------------------------------------------------
    # 2. ServiceRequest Extensions
    # -------------------------------------------------------------------------
    with op.batch_alter_table('service_requests', schema=None) as batch_op:
        batch_op.add_column(sa.Column('assigned_technician_id', app.core.database.GUID(), nullable=True))
        batch_op.add_column(sa.Column(
            'urgency',
            urgency_col,
            server_default='normal',
            nullable=False
        ))
        batch_op.add_column(sa.Column('tracking_token_hash', sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column('customer_progress_update', sa.Text(), nullable=True))
        batch_op.add_column(sa.Column('approved_completion_date', sa.Date(), nullable=True))
        batch_op.add_column(sa.Column('technician_notes', sa.Text(), nullable=True))
        batch_op.add_column(sa.Column('required_parts', sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column('estimated_cost', sa.Numeric(precision=12, scale=2), nullable=True))
        batch_op.add_column(sa.Column('final_charges', sa.Numeric(precision=12, scale=2), nullable=True))
        batch_op.add_column(sa.Column('verified_by_user_id', app.core.database.GUID(), nullable=True))
        batch_op.add_column(sa.Column('verified_at', sa.DateTime(timezone=True), nullable=True))

        # Indexes
        batch_op.create_index(batch_op.f('ix_service_requests_assigned_technician_id'), ['assigned_technician_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_service_requests_urgency'), ['urgency'], unique=False)
        batch_op.create_index(batch_op.f('ix_service_requests_tracking_token_hash'), ['tracking_token_hash'], unique=True)
        batch_op.create_index(batch_op.f('ix_service_requests_verified_by_user_id'), ['verified_by_user_id'], unique=False)

        # Foreign Key Constraints
        batch_op.create_foreign_key(
            'fk_service_requests_assigned_technician',
            'users',
            ['assigned_technician_id'],
            ['id'],
            ondelete='SET NULL'
        )
        batch_op.create_foreign_key(
            'fk_service_requests_verified_by_user',
            'users',
            ['verified_by_user_id'],
            ['id'],
            ondelete='SET NULL'
        )

    # -------------------------------------------------------------------------
    # 3. Create ServiceStatusHistory Table (Reusing existing service_request_status)
    # -------------------------------------------------------------------------
    op.create_table(
        'service_status_history',
        sa.Column('id', app.core.database.GUID(), nullable=False),
        sa.Column('service_request_id', app.core.database.GUID(), nullable=False),
        sa.Column('from_status', status_col, nullable=True),
        sa.Column('to_status', status_col, nullable=False),
        sa.Column('changed_by_user_id', app.core.database.GUID(), nullable=True),
        sa.Column('internal_notes', sa.Text(), nullable=True),
        sa.Column('customer_visible_notes', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['service_request_id'], ['service_requests.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['changed_by_user_id'], ['users.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id')
    )
    with op.batch_alter_table('service_status_history', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_service_status_history_service_request_id'), ['service_request_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_service_status_history_changed_by_user_id'), ['changed_by_user_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_service_status_history_created_at'), ['created_at'], unique=False)

    # -------------------------------------------------------------------------
    # 4. Create ServiceIdSequence Table (Concurrency-Safe Service Number Sequence)
    # -------------------------------------------------------------------------
    op.create_table(
        'service_id_sequences',
        sa.Column('year', sa.Integer(), nullable=False),
        sa.Column('last_seq', sa.Integer(), nullable=False, server_default='0'),
        sa.PrimaryKeyConstraint('year')
    )


def downgrade() -> None:
    # 1. Drop sequences table
    op.drop_table('service_id_sequences')

    # 2. Drop service status history
    with op.batch_alter_table('service_status_history', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_service_status_history_created_at'))
        batch_op.drop_index(batch_op.f('ix_service_status_history_changed_by_user_id'))
        batch_op.drop_index(batch_op.f('ix_service_status_history_service_request_id'))
    op.drop_table('service_status_history')

    # 3. Revert service_requests extensions
    with op.batch_alter_table('service_requests', schema=None) as batch_op:
        batch_op.drop_constraint('fk_service_requests_verified_by_user', type_='foreignkey')
        batch_op.drop_constraint('fk_service_requests_assigned_technician', type_='foreignkey')
        batch_op.drop_index(batch_op.f('ix_service_requests_verified_by_user_id'))
        batch_op.drop_index(batch_op.f('ix_service_requests_tracking_token_hash'))
        batch_op.drop_index(batch_op.f('ix_service_requests_urgency'))
        batch_op.drop_index(batch_op.f('ix_service_requests_assigned_technician_id'))

        batch_op.drop_column('verified_at')
        batch_op.drop_column('verified_by_user_id')
        batch_op.drop_column('final_charges')
        batch_op.drop_column('estimated_cost')
        batch_op.drop_column('required_parts')
        batch_op.drop_column('technician_notes')
        batch_op.drop_column('approved_completion_date')
        batch_op.drop_column('customer_progress_update')
        batch_op.drop_column('tracking_token_hash')
        batch_op.drop_column('urgency')
        batch_op.drop_column('assigned_technician_id')

    # 4. Revert customers extensions
    with op.batch_alter_table('customers', schema=None) as batch_op:
        batch_op.drop_column('customer_type')
        batch_op.drop_column('company_name')

    # 5. Drop ONLY the new Sprint 2 enum types on PostgreSQL
    # DO NOT drop 'service_request_status', 'user_role', or 'payment_status' (Sprint 1 types)
    bind = op.get_bind()
    if bind.dialect.name == 'postgresql':
        sa.Enum(name='service_request_urgency').drop(bind, checkfirst=True)
        sa.Enum(name='customer_type').drop(bind, checkfirst=True)
