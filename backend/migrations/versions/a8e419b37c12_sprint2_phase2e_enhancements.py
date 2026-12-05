"""sprint2_phase2e_enhancements

Revision ID: a8e419b37c12
Revises: f4b18c99e231
Create Date: 2026-11-29 23:45:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
import app.core.database


# revision identifiers, used by Alembic.
revision: str = 'a8e419b37c12'
down_revision: Union[str, None] = 'f4b18c99e231'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == 'postgresql'

    # -------------------------------------------------------------------------
    # 0. PostgreSQL Enum Type Handling
    # -------------------------------------------------------------------------
    if is_postgres:
        postgresql.ENUM('pending', 'approved', 'rejected', name='estimate_approval_status').create(bind, checkfirst=True)
        postgresql.ENUM('approved', 'rejected', 'invalidated', name='estimate_decision_type').create(bind, checkfirst=True)
        postgresql.ENUM('cash', 'upi', 'neft', 'cheque', 'card', 'other', name='payment_method').create(bind, checkfirst=True)
        postgresql.ENUM('payment', 'waiver', 'refund', name='payment_transaction_type').create(bind, checkfirst=True)

    estimate_approval_status_col = (
        postgresql.ENUM('pending', 'approved', 'rejected', name='estimate_approval_status', create_type=False)
        if is_postgres else
        sa.Enum('pending', 'approved', 'rejected', name='estimate_approval_status')
    )

    estimate_decision_type_col = (
        postgresql.ENUM('approved', 'rejected', 'invalidated', name='estimate_decision_type', create_type=False)
        if is_postgres else
        sa.Enum('approved', 'rejected', 'invalidated', name='estimate_decision_type')
    )

    payment_method_col = (
        postgresql.ENUM('cash', 'upi', 'neft', 'cheque', 'card', 'other', name='payment_method', create_type=False)
        if is_postgres else
        sa.Enum('cash', 'upi', 'neft', 'cheque', 'card', 'other', name='payment_method')
    )

    payment_transaction_type_col = (
        postgresql.ENUM('payment', 'waiver', 'refund', name='payment_transaction_type', create_type=False)
        if is_postgres else
        sa.Enum('payment', 'waiver', 'refund', name='payment_transaction_type')
    )

    # -------------------------------------------------------------------------
    # 1. Extend ServiceRequest with Estimate Approval Audit
    # -------------------------------------------------------------------------
    with op.batch_alter_table('service_requests', schema=None) as batch_op:
        batch_op.add_column(sa.Column('estimate_approved_at', sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column('estimate_approved_by_user_id', app.core.database.GUID(), nullable=True))
        batch_op.add_column(sa.Column('estimate_approval_method', sa.String(length=50), nullable=True))
        batch_op.add_column(sa.Column('estimate_approval_notes', sa.Text(), nullable=True))
        batch_op.add_column(sa.Column(
            'estimate_approval_status',
            estimate_approval_status_col,
            server_default='pending',
            nullable=False
        ))
        batch_op.create_foreign_key(
            'fk_service_requests_estimate_approved_by',
            'users',
            ['estimate_approved_by_user_id'],
            ['id'],
            ondelete='SET NULL'
        )
        batch_op.create_index(
            'ix_service_requests_estimate_approval_status',
            ['estimate_approval_status']
        )
        batch_op.create_index(
            'ix_service_requests_estimate_approved_by_user_id',
            ['estimate_approved_by_user_id']
        )

    # -------------------------------------------------------------------------
    # 2. Create estimate_approval_history table
    # -------------------------------------------------------------------------
    op.create_table(
        'estimate_approval_history',
        sa.Column('id', app.core.database.GUID(), nullable=False),
        sa.Column('service_request_id', app.core.database.GUID(), nullable=False),
        sa.Column('estimate_amount', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('decision', estimate_decision_type_col, nullable=False),
        sa.Column('decided_by_user_id', app.core.database.GUID(), nullable=False),
        sa.Column('decided_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('communication_method', sa.String(length=50), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.CheckConstraint(
            'estimate_amount >= 0',
            name='ck_estimate_approval_history_amount_non_negative'
        ),
        sa.ForeignKeyConstraint(
            ['decided_by_user_id'],
            ['users.id'],
            name='fk_estimate_approval_history_decided_by_user_id',
            ondelete='RESTRICT'
        ),
        sa.ForeignKeyConstraint(
            ['service_request_id'],
            ['service_requests.id'],
            name='fk_estimate_approval_history_service_request_id',
            ondelete='RESTRICT'
        ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(
        'ix_estimate_approval_history_service_request_id',
        'estimate_approval_history',
        ['service_request_id']
    )
    op.create_index(
        'ix_estimate_approval_history_decided_at',
        'estimate_approval_history',
        ['decided_at']
    )

    # -------------------------------------------------------------------------
    # 3. Create technician_assignments table
    # -------------------------------------------------------------------------
    op.create_table(
        'technician_assignments',
        sa.Column('id', app.core.database.GUID(), nullable=False),
        sa.Column('service_request_id', app.core.database.GUID(), nullable=False),
        sa.Column('technician_id', app.core.database.GUID(), nullable=False),
        sa.Column('assigned_by_user_id', app.core.database.GUID(), nullable=False),
        sa.Column('reassignment_reason', sa.Text(), nullable=True),
        sa.Column('assigned_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ['assigned_by_user_id'],
            ['users.id'],
            name='fk_technician_assignments_assigned_by_user_id',
            ondelete='RESTRICT'
        ),
        sa.ForeignKeyConstraint(
            ['service_request_id'],
            ['service_requests.id'],
            name='fk_technician_assignments_service_request_id',
            ondelete='RESTRICT'
        ),
        sa.ForeignKeyConstraint(
            ['technician_id'],
            ['users.id'],
            name='fk_technician_assignments_technician_id',
            ondelete='RESTRICT'
        ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(
        'ix_technician_assignments_service_request_id',
        'technician_assignments',
        ['service_request_id']
    )
    op.create_index(
        'ix_technician_assignments_technician_id',
        'technician_assignments',
        ['technician_id']
    )
    op.create_index(
        'ix_technician_assignments_assigned_at',
        'technician_assignments',
        ['assigned_at']
    )

    # -------------------------------------------------------------------------
    # 4. Create payment_transactions table with CHECK constraints
    # -------------------------------------------------------------------------
    op.create_table(
        'payment_transactions',
        sa.Column('id', app.core.database.GUID(), nullable=False),
        sa.Column('service_request_id', app.core.database.GUID(), nullable=False),
        sa.Column('amount', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('transaction_type', payment_transaction_type_col, server_default='payment', nullable=False),
        sa.Column('payment_method', payment_method_col, nullable=True),
        sa.Column('reference_number', sa.String(length=100), nullable=True),
        sa.Column('received_by_user_id', app.core.database.GUID(), nullable=False),
        sa.Column('received_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.CheckConstraint(
            'amount > 0',
            name='ck_payment_transactions_amount_positive'
        ),
        sa.CheckConstraint(
            "(transaction_type != 'payment' AND transaction_type != 'refund') OR payment_method IS NOT NULL",
            name='ck_payment_transactions_method_required'
        ),
        sa.CheckConstraint(
            "transaction_type != 'waiver' OR (notes IS NOT NULL AND length(trim(notes)) > 0)",
            name='ck_payment_transactions_waiver_notes_required'
        ),
        sa.ForeignKeyConstraint(
            ['received_by_user_id'],
            ['users.id'],
            name='fk_payment_transactions_received_by_user_id',
            ondelete='RESTRICT'
        ),
        sa.ForeignKeyConstraint(
            ['service_request_id'],
            ['service_requests.id'],
            name='fk_payment_transactions_service_request_id',
            ondelete='RESTRICT'
        ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(
        'ix_payment_transactions_service_request_id',
        'payment_transactions',
        ['service_request_id']
    )
    op.create_index(
        'ix_payment_transactions_received_at',
        'payment_transactions',
        ['received_at']
    )
    op.create_index(
        'ix_payment_transactions_transaction_type',
        'payment_transactions',
        ['transaction_type']
    )


def downgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == 'postgresql'

    # Drop payment_transactions
    op.drop_index('ix_payment_transactions_transaction_type', table_name='payment_transactions')
    op.drop_index('ix_payment_transactions_received_at', table_name='payment_transactions')
    op.drop_index('ix_payment_transactions_service_request_id', table_name='payment_transactions')
    op.drop_table('payment_transactions')

    # Drop technician_assignments
    op.drop_index('ix_technician_assignments_assigned_at', table_name='technician_assignments')
    op.drop_index('ix_technician_assignments_technician_id', table_name='technician_assignments')
    op.drop_index('ix_technician_assignments_service_request_id', table_name='technician_assignments')
    op.drop_table('technician_assignments')

    # Drop estimate_approval_history
    op.drop_index('ix_estimate_approval_history_decided_at', table_name='estimate_approval_history')
    op.drop_index('ix_estimate_approval_history_service_request_id', table_name='estimate_approval_history')
    op.drop_table('estimate_approval_history')

    # Revert ServiceRequest extensions
    with op.batch_alter_table('service_requests', schema=None) as batch_op:
        batch_op.drop_index('ix_service_requests_estimate_approved_by_user_id')
        batch_op.drop_index('ix_service_requests_estimate_approval_status')
        batch_op.drop_constraint('fk_service_requests_estimate_approved_by', type_='foreignkey')
        batch_op.drop_column('estimate_approval_status')
        batch_op.drop_column('estimate_approval_notes')
        batch_op.drop_column('estimate_approval_method')
        batch_op.drop_column('estimate_approved_by_user_id')
        batch_op.drop_column('estimate_approved_at')

    # Drop enums on PostgreSQL
    if is_postgres:
        op.execute("DROP TYPE IF EXISTS payment_transaction_type;")
        op.execute("DROP TYPE IF EXISTS payment_method;")
        op.execute("DROP TYPE IF EXISTS estimate_decision_type;")
        op.execute("DROP TYPE IF EXISTS estimate_approval_status;")
