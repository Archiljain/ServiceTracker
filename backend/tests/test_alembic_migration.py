import os
import tempfile
import pytest
from alembic.config import Config
from alembic import command
from sqlalchemy import create_engine, inspect


def test_alembic_migration_upgrade_and_downgrade():
    """
    Tests that Alembic migrations run cleanly up to head and downgrade back
    without errors, verifying DDL integrity against SQLite batch mode.
    """
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp:
        db_path = tmp.name

    try:
        sqlite_url = f"sqlite:///{db_path}"
        backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        ini_path = os.path.join(backend_dir, "alembic.ini")

        alembic_cfg = Config(ini_path)
        alembic_cfg.set_main_option("sqlalchemy.url", sqlite_url)
        alembic_cfg.set_main_option("script_location", os.path.join(backend_dir, "migrations"))

        test_engine = create_engine(sqlite_url)
        with test_engine.connect() as connection:
            alembic_cfg.attributes["connection"] = connection

            # 1. Run upgrade to head
            command.upgrade(alembic_cfg, "head")

            # 2. Inspect created tables and columns
            inspector = inspect(connection)
            tables = inspector.get_table_names()

            assert "customers" in tables
            assert "service_requests" in tables
            assert "service_status_history" in tables
            assert "service_id_sequences" in tables

            cust_cols = [c["name"] for c in inspector.get_columns("customers")]
            assert "company_name" in cust_cols
            assert "customer_type" in cust_cols

            sr_cols = [c["name"] for c in inspector.get_columns("service_requests")]
            assert "assigned_technician_id" in sr_cols
            assert "urgency" in sr_cols
            assert "tracking_token_hash" in sr_cols
            assert "customer_progress_update" in sr_cols
            assert "approved_completion_date" in sr_cols
            assert "technician_notes" in sr_cols
            assert "required_parts" in sr_cols
            assert "estimated_cost" in sr_cols
            assert "final_charges" in sr_cols
            assert "verified_by_user_id" in sr_cols
            assert "verified_at" in sr_cols

            history_cols = [c["name"] for c in inspector.get_columns("service_status_history")]
            assert "from_status" in history_cols
            assert "to_status" in history_cols
            assert "changed_by_user_id" in history_cols

            # Test Phase 2E enhancements present in head
            assert "estimate_approval_history" in tables
            assert "technician_assignments" in tables
            assert "payment_transactions" in tables
            assert "estimate_approval_status" in sr_cols
            assert "estimate_approved_at" in sr_cols

            pt_cols = [c["name"] for c in inspector.get_columns("payment_transactions")]
            assert "transaction_type" in pt_cols

            # 3. Test downgrade back by 1 revision (downgrades Phase 2E back to f4b18c99e231)
            command.downgrade(alembic_cfg, "-1")

            inspector_after = inspect(connection)
            tables_after = inspector_after.get_table_names()
            assert "estimate_approval_history" not in tables_after
            assert "technician_assignments" not in tables_after
            assert "payment_transactions" not in tables_after
            sr_cols_after = [c["name"] for c in inspector_after.get_columns("service_requests")]
            assert "estimate_approval_status" not in sr_cols_after

            # 4. Test downgrade back to Sprint 1 (ec335c95f130)
            command.downgrade(alembic_cfg, "-1")

            inspector_sprint1 = inspect(connection)
            tables_sprint1 = inspector_sprint1.get_table_names()
            assert "service_status_history" not in tables_sprint1
            assert "service_id_sequences" not in tables_sprint1

        test_engine.dispose()

    finally:
        if os.path.exists(db_path):
            try:
                os.remove(db_path)
            except Exception:
                pass
