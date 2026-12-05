"""
Live Supabase PostgreSQL E2E Verification Script for ServiceTrack Sprint 2.5
This script connects via FastAPI TestClient directly to the live Supabase PostgreSQL database
configured in backend/.env, carrying out the required test sequence.
"""
import sys
import os
import json
import uuid
from decimal import Decimal
from datetime import datetime, timezone

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from sqlalchemy import text
from app.main import app
from app.core.database import SessionLocal, engine
from app.core.security import get_password_hash, create_access_token
from app.models import (
    User, UserRole, Customer, CustomerType, ServiceRequest,
    ServiceRequestStatus, PaymentStatus, ServiceRequestUrgency,
    EstimateApprovalStatus, PaymentMethod, PaymentTransactionType
)

results = []

def record(test_name: str, passed: bool, endpoint: str, status_code: int, details: dict):
    results.append({
        "test": test_name,
        "status": "PASS" if passed else "FAIL",
        "endpoint": endpoint,
        "http_status": status_code,
        "details": details
    })
    print(f"[{'PASS' if passed else 'FAIL'}] {test_name} ({endpoint} -> {status_code})")

client = TestClient(app)
db = SessionLocal()

try:
    print("=================================================================")
    print("STEP 1: Database Connectivity & Version Check")
    print("=================================================================")
    ver = db.execute(text("SELECT version();")).scalar()
    rev = db.execute(text("SELECT version_num FROM alembic_version;")).scalar()
    assert rev == "a8e419b37c12", f"Expected revision a8e419b37c12, got {rev}"
    record("1. Database Connectivity & Revision", True, "N/A (Direct DB)", 200, {
        "engine_dialect": engine.dialect.name,
        "alembic_revision": rev,
        "version_prefix": ver[:30] + "..." if ver else "unknown"
    })

    print("\n=================================================================")
    print("STEP 2: Authentication & Role Verification")
    print("=================================================================")
    tag = uuid.uuid4().hex[:6]
    admin_email = f"test.admin.{tag}@servicetrack.internal"
    tech1_email = f"test.tech1.{tag}@servicetrack.internal"
    tech2_email = f"test.tech2.{tag}@servicetrack.internal"
    inactive_email = f"test.inactive.{tag}@servicetrack.internal"
    pwd = "TestSecurePassword123!"
    pwd_hash = get_password_hash(pwd)

    admin_user = User(full_name=f"Live Test Admin {tag}", email=admin_email, password_hash=pwd_hash, role=UserRole.ADMIN, is_active=True)
    tech1_user = User(full_name=f"Live Test Tech One {tag}", email=tech1_email, password_hash=pwd_hash, role=UserRole.TECHNICIAN, is_active=True)
    tech2_user = User(full_name=f"Live Test Tech Two {tag}", email=tech2_email, password_hash=pwd_hash, role=UserRole.TECHNICIAN, is_active=True)
    inactive_user = User(full_name=f"Live Test Inactive {tag}", email=inactive_email, password_hash=pwd_hash, role=UserRole.OFFICE, is_active=False)

    db.add_all([admin_user, tech1_user, tech2_user, inactive_user])
    db.commit()
    db.refresh(admin_user)
    db.refresh(tech1_user)
    db.refresh(tech2_user)
    db.refresh(inactive_user)

    # 2a. Login Admin
    r_admin_login = client.post("/api/v1/auth/login", json={"email": admin_email, "password": pwd})
    admin_token = r_admin_login.json().get("access_token")
    record("2a. Admin Login", r_admin_login.status_code == 200 and bool(admin_token), "/api/v1/auth/login", r_admin_login.status_code, {
        "token_type": r_admin_login.json().get("token_type")
    })

    # 2b. Login Tech
    r_tech_login = client.post("/api/v1/auth/login", json={"email": tech1_email, "password": pwd})
    tech1_token = r_tech_login.json().get("access_token")
    r_tech2_login = client.post("/api/v1/auth/login", json={"email": tech2_email, "password": pwd})
    tech2_token = r_tech2_login.json().get("access_token")
    record("2b. Technician Login", r_tech_login.status_code == 200 and bool(tech1_token), "/api/v1/auth/login", r_tech_login.status_code, {})

    # 2c. /auth/me
    r_me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {admin_token}"})
    me_data = r_me.json()
    record("2c. Current User Me Endpoint", r_me.status_code == 200 and me_data.get("role") == "admin", "/api/v1/auth/me", r_me.status_code, {
        "role": me_data.get("role"),
        "is_active": me_data.get("is_active")
    })

    # 2d. Inactive user rejection
    r_inactive = client.post("/api/v1/auth/login", json={"email": inactive_email, "password": pwd})
    record("2d. Inactive User Login Block", r_inactive.status_code in (400, 403), "/api/v1/auth/login", r_inactive.status_code, {
        "detail": r_inactive.json().get("detail")
    })

    # 2e. Role restriction: Tech cannot access admin/office queue
    r_forbidden = client.get("/api/v1/office/queue", headers={"Authorization": f"Bearer {tech1_token}"})
    record("2e. Technician Office Queue Access Rejection", r_forbidden.status_code == 403, "/api/v1/office/queue", r_forbidden.status_code, {
        "detail": r_forbidden.json().get("detail")
    })

    print("\n=================================================================")
    print("STEP 3: Customer and Service Registration")
    print("=================================================================")
    # 3a. Create individual customer
    indiv_phone = f"98{uuid.uuid4().int % 100000000:08d}"
    r_indiv_cust = client.post("/api/v1/customers/", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "full_name": f"Priya Textiles {tag}",
        "mobile_number": indiv_phone,
        "customer_type": "individual"
    })
    indiv_cust_data = r_indiv_cust.json()
    record("3a. Individual Customer Creation", r_indiv_cust.status_code == 201, "/api/v1/customers/", r_indiv_cust.status_code, {
        "id": indiv_cust_data.get("id"),
        "type": indiv_cust_data.get("customer_type")
    })

    # 3b. Create business customer
    biz_phone = f"97{uuid.uuid4().int % 100000000:08d}"
    r_biz_cust = client.post("/api/v1/customers/", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "full_name": f"Ramesh Kumar {tag}",
        "company_name": f"Sri Lakshmi Mills {tag}",
        "mobile_number": biz_phone,
        "customer_type": "business"
    })
    biz_cust_data = r_biz_cust.json()
    record("3b. Business Customer Creation", r_biz_cust.status_code == 201, "/api/v1/customers/", r_biz_cust.status_code, {
        "id": biz_cust_data.get("id"),
        "company_name": biz_cust_data.get("company_name")
    })

    # 3c. Register service requests
    r_sr1 = client.post("/api/v1/service-requests/", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "customer_id": indiv_cust_data.get("id"),
        "machine_brand": "Brother",
        "machine_model": "S-7300A",
        "machine_category": "Direct Drive Lockstitch",
        "reported_problem": "Needle thread trimmer timing offset",
        "urgency": "high"
    })
    sr1_data = r_sr1.json()
    raw_token_1 = sr1_data.get("tracking_token")

    r_sr2 = client.post("/api/v1/service-requests/", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "customer_id": biz_cust_data.get("id"),
        "machine_brand": "Juki",
        "machine_model": "MO-6814S",
        "machine_category": "4-Thread Overlock",
        "reported_problem": "Oil pump gear slipping under high speed",
        "urgency": "urgent"
    })
    sr2_data = r_sr2.json()

    # DB token hash check
    row_sr1 = db.execute(text("SELECT tracking_token_hash FROM service_requests WHERE id = :id"), {"id": sr1_data.get("id")}).fetchone()
    has_hash_in_db = bool(row_sr1 and row_sr1[0] and len(row_sr1[0]) == 64)
    raw_not_in_db = (row_sr1[0] != raw_token_1) if row_sr1 else False

    record("3c. Service Registration with Token Hashing & Unique IDs", (
        r_sr1.status_code == 201 and r_sr2.status_code == 201
        and sr1_data.get("service_number") != sr2_data.get("service_number")
        and bool(raw_token_1) and has_hash_in_db and raw_not_in_db
    ), "/api/v1/service-requests/", r_sr1.status_code, {
        "sr1_number": sr1_data.get("service_number"),
        "sr2_number": sr2_data.get("service_number"),
        "token_returned_at_registration": bool(raw_token_1),
        "db_stores_sha256_hash_only": has_hash_in_db and raw_not_in_db
    })

    print("\n=================================================================")
    print("STEP 4: Technician Workflow, Assignments & Privacy")
    print("=================================================================")
    # 4a. Office assigns SR1 to Tech 1
    r_assign = client.patch(f"/api/v1/office/requests/{sr1_data['id']}/assign", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "technician_id": str(tech1_user.id),
        "reassignment_reason": "Assigned for electronic panel inspection"
    })
    record("4a. Office Assigns Technician", r_assign.status_code == 200, f"/api/v1/office/requests/{sr1_data['id']}/assign", r_assign.status_code, {})

    # Check assignment history
    r_assign_hist = client.get(f"/api/v1/office/requests/{sr1_data['id']}/assignments", headers={"Authorization": f"Bearer {admin_token}"})
    assign_hist_data = r_assign_hist.json()
    record("4b. Assignment History Retention", r_assign_hist.status_code == 200 and len(assign_hist_data) >= 1, f"/api/v1/office/requests/{sr1_data['id']}/assignments", r_assign_hist.status_code, {
        "history_count": len(assign_hist_data),
        "technician_id": assign_hist_data[0].get("technician_id") if assign_hist_data else None
    })

    # 4c. Tech 1 views assigned job
    r_tech_job = client.get(f"/api/v1/technician/jobs/{sr1_data['id']}", headers={"Authorization": f"Bearer {tech1_token}"})
    job_data = r_tech_job.json()
    cust_view = job_data.get("customer", {})
    privacy_intact = ("mobile_number" not in cust_view and "email" not in cust_view and "phone" not in cust_view)

    record("4c. Technician Job Detail & Customer Contact Privacy", r_tech_job.status_code == 200 and privacy_intact, f"/api/v1/technician/jobs/{sr1_data['id']}", r_tech_job.status_code, {
        "customer_name_exposed": cust_view.get("full_name"),
        "phone_hidden": "mobile_number" not in cust_view,
        "email_hidden": "email" not in cust_view
    })

    # 4d. Tech 2 cannot see Tech 1's job
    r_tech2_denied = client.get(f"/api/v1/technician/jobs/{sr1_data['id']}", headers={"Authorization": f"Bearer {tech2_token}"})
    record("4d. Isolation: Tech 2 Blocked from Tech 1 Job", r_tech2_denied.status_code == 404, f"/api/v1/technician/jobs/{sr1_data['id']}", r_tech2_denied.status_code, {})

    # 4e. Tech 1 performs work update: received -> diagnosing
    r_work_up = client.patch(f"/api/v1/technician/jobs/{sr1_data['id']}/work-update", headers={"Authorization": f"Bearer {tech1_token}"}, json={
        "status": "diagnosing",
        "technician_notes": "Solenoid driver resistance high. Trimmer blade sharp."
    })
    record("4e. Technician Work Update & Status Transition", r_work_up.status_code == 200 and r_work_up.json().get("status") == "diagnosing", f"/api/v1/technician/jobs/{sr1_data['id']}/work-update", r_work_up.status_code, {
        "new_status": r_work_up.json().get("status")
    })

    # 4f. Tech cannot publish customer updates or mark ready_for_delivery
    r_tech_cust_up = client.patch(f"/api/v1/technician/jobs/{sr1_data['id']}/work-update", headers={"Authorization": f"Bearer {tech1_token}"}, json={
        "customer_progress_update": "Technician illegal message"
    })
    r_tech_rfd = client.patch(f"/api/v1/technician/jobs/{sr1_data['id']}/work-update", headers={"Authorization": f"Bearer {tech1_token}"}, json={
        "status": "ready_for_delivery"
    })
    record("4f. Technician Prohibited Actions Blocked", r_tech_cust_up.status_code == 403 and r_tech_rfd.status_code == 403, f"/api/v1/technician/jobs/{sr1_data['id']}/work-update", r_tech_rfd.status_code, {
        "customer_update_block_status": r_tech_cust_up.status_code,
        "ready_for_delivery_block_status": r_tech_rfd.status_code
    })

    print("\n=================================================================")
    print("STEP 5: Office Estimate, Invalidation & Unapproved Payment Block")
    print("=================================================================")
    # 5a. Set estimate of 3500
    r_est1 = client.patch(f"/api/v1/office/requests/{sr1_data['id']}/estimate", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "estimated_cost": 3500.00,
        "expected_completion_date": "2026-12-05",
        "customer_notes": "Estimated cost ₹3500 for trimmer assembly replacement",
        "transition_to_estimated": True
    })
    record("5a. Office Sets Initial Estimate", r_est1.status_code == 200 and r_est1.json().get("estimate_approval_status") == "pending", f"/api/v1/office/requests/{sr1_data['id']}/estimate", r_est1.status_code, {
        "status": r_est1.json().get("status"),
        "estimate_approval_status": r_est1.json().get("estimate_approval_status")
    })

    # 5b. Unapproved estimate cannot accept payment
    r_pay_unapproved = client.post(f"/api/v1/office/requests/{sr1_data['id']}/payments", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "amount": 1000.00,
        "payment_method": "cash"
    })
    record("5b. Unapproved Estimate Payment Collection Block", r_pay_unapproved.status_code == 400, f"/api/v1/office/requests/{sr1_data['id']}/payments", r_pay_unapproved.status_code, {
        "detail": r_pay_unapproved.json().get("detail")
    })

    # 5c. Approve estimate
    r_appr = client.post(f"/api/v1/office/requests/{sr1_data['id']}/estimate-decision", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "decision": "approved",
        "approval_method": "phone",
        "notes": "Spoke to customer Priya; approved repair budget."
    })
    record("5c. Office Records Customer Estimate Approval", r_appr.status_code == 200 and r_appr.json().get("estimate_approval_status") == "approved", f"/api/v1/office/requests/{sr1_data['id']}/estimate-decision", r_appr.status_code, {})

    # 5d. Edit estimate to 4800 -> must invalidate previous approval
    r_est2 = client.patch(f"/api/v1/office/requests/{sr1_data['id']}/estimate", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "estimated_cost": 4800.00,
        "customer_notes": "Found damaged cam needing OEM replacement. Revised estimate ₹4800."
    })
    r_est_hist = client.get(f"/api/v1/office/requests/{sr1_data['id']}/estimate-history", headers={"Authorization": f"Bearer {admin_token}"})
    est_hist_data = r_est_hist.json()
    has_inv = any(h.get("decision") == "invalidated" for h in est_hist_data)
    has_appr = any(h.get("decision") == "approved" for h in est_hist_data)

    record("5d. Estimate Revision Invalidation & History Audit", (
        r_est2.status_code == 200
        and r_est2.json().get("estimate_approval_status") == "pending"
        and has_inv and has_appr
    ), f"/api/v1/office/requests/{sr1_data['id']}/estimate", r_est2.status_code, {
        "status_after_edit": r_est2.json().get("estimate_approval_status"),
        "history_entries": len(est_hist_data),
        "invalidation_found": has_inv
    })

    # Re-approve estimate at 4800
    client.post(f"/api/v1/office/requests/{sr1_data['id']}/estimate-decision", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "decision": "approved",
        "approval_method": "whatsapp",
        "notes": "Customer confirmed ₹4800 on WhatsApp"
    })

    print("\n=================================================================")
    print("STEP 6: Public Customer Tracking Verification")
    print("=================================================================")
    # 6a. Public tracking with valid token
    r_track = client.get(f"/api/v1/public/track/{raw_token_1}")
    track_data = r_track.json()
    public_privacy = (
        "technician_notes" not in track_data
        and "internal_notes" not in track_data
        and "assigned_technician_id" not in track_data
        and "tracking_token_hash" not in track_data
        and "estimated_cost" not in track_data
        and "payment_status" not in track_data
    )
    record("6a. Public Tracking Unauthenticated & Privacy Filtered", r_track.status_code == 200 and public_privacy, f"/api/v1/public/track/{raw_token_1[:8]}...", r_track.status_code, {
        "service_number": track_data.get("service_number"),
        "customer_name": track_data.get("customer_name"),
        "masked_mobile": track_data.get("masked_mobile_number"),
        "internal_notes_hidden": "internal_notes" not in track_data,
        "financials_hidden": "estimated_cost" not in track_data
    })

    # 6b. Invalid token returns generic 404
    r_track_invalid = client.get("/api/v1/public/track/trk_invalidnonexistenttoken999")
    record("6b. Invalid Tracking Token 404 Response", r_track_invalid.status_code == 404, "/api/v1/public/track/invalid", r_track_invalid.status_code, {
        "detail": r_track_invalid.json().get("detail")
    })

    print("\n=================================================================")
    print("STEP 7: Payment, Waiver & DB-Level CHECK Constraints")
    print("=================================================================")
    # 7a. Record partial payment of 3000
    r_p1 = client.post(f"/api/v1/office/requests/{sr1_data['id']}/payments", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "amount": 3000.00,
        "payment_method": "upi",
        "reference_number": "UPI/SUPABASE/992201",
        "notes": "Advance payment by customer"
    })
    record("7a. Partial Payment Transaction", r_p1.status_code == 200 and r_p1.json().get("transaction_type") == "payment", f"/api/v1/office/requests/{sr1_data['id']}/payments", r_p1.status_code, {
        "amount": r_p1.json().get("amount"),
        "transaction_type": r_p1.json().get("transaction_type")
    })

    # 7b. Record waiver of remaining 1800
    r_w1 = client.post(f"/api/v1/office/requests/{sr1_data['id']}/waiver", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "amount": 1800.00,
        "reason": "Goodwill gesture for delay in cam procurement"
    })
    record("7b. Payment Waiver Transaction", r_w1.status_code == 200 and r_w1.json().get("transaction_type") == "waiver", f"/api/v1/office/requests/{sr1_data['id']}/waiver", r_w1.status_code, {
        "amount": r_w1.json().get("amount"),
        "notes": r_w1.json().get("notes")
    })

    # 7c. Reconciled summary verification
    r_summary = client.get(f"/api/v1/office/requests/{sr1_data['id']}/payments", headers={"Authorization": f"Bearer {admin_token}"})
    summary_data = r_summary.json()
    record("7c. Payment & Waiver Semantic Reconciliation", (
        r_summary.status_code == 200
        and summary_data.get("total_paid") == "3000.00"
        and summary_data.get("total_waived") == "1800.00"
        and summary_data.get("balance_due") == "0.00"
        and summary_data.get("is_partially_waived") is True
    ), f"/api/v1/office/requests/{sr1_data['id']}/payments", r_summary.status_code, {
        "total_paid": summary_data.get("total_paid"),
        "total_waived": summary_data.get("total_waived"),
        "total_credited": summary_data.get("total_credited"),
        "balance_due": summary_data.get("balance_due"),
        "payment_status": summary_data.get("payment_status"),
        "is_partially_waived": summary_data.get("is_partially_waived")
    })

    # 7d. Overpayment block
    r_overpay = client.post(f"/api/v1/office/requests/{sr1_data['id']}/payments", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "amount": 500.00,
        "payment_method": "cash"
    })
    record("7d. Overpayment Prevention", r_overpay.status_code == 400, f"/api/v1/office/requests/{sr1_data['id']}/payments", r_overpay.status_code, {
        "detail": r_overpay.json().get("detail")
    })

    # 7e. Test PostgreSQL Check Constraints directly on the live database
    print("\n--- Testing PostgreSQL CHECK constraints on live DB ---")
    # Check 1: amount > 0
    ck1_passed = False
    try:
        db.execute(text("""
            INSERT INTO payment_transactions (id, service_request_id, amount, transaction_type, payment_method, received_by_user_id, received_at)
            VALUES (:id, :sr_id, -100.00, 'payment', 'cash', :user_id, now())
        """), {"id": str(uuid.uuid4()), "sr_id": sr1_data["id"], "user_id": str(admin_user.id)})
        db.commit()
    except Exception as e:
        db.rollback()
        ck1_passed = "ck_payment_transactions_amount_positive" in str(e).lower() or "check constraint" in str(e).lower()

    # Check 2: method required for payments
    ck2_passed = False
    try:
        db.execute(text("""
            INSERT INTO payment_transactions (id, service_request_id, amount, transaction_type, payment_method, received_by_user_id, received_at)
            VALUES (:id, :sr_id, 100.00, 'payment', NULL, :user_id, now())
        """), {"id": str(uuid.uuid4()), "sr_id": sr1_data["id"], "user_id": str(admin_user.id)})
        db.commit()
    except Exception as e:
        db.rollback()
        ck2_passed = "ck_payment_transactions_method_required" in str(e).lower() or "check constraint" in str(e).lower()

    # Check 3: notes required for waivers
    ck3_passed = False
    try:
        db.execute(text("""
            INSERT INTO payment_transactions (id, service_request_id, amount, transaction_type, payment_method, received_by_user_id, received_at, notes)
            VALUES (:id, :sr_id, 100.00, 'waiver', NULL, :user_id, now(), '   ')
        """), {"id": str(uuid.uuid4()), "sr_id": sr1_data["id"], "user_id": str(admin_user.id)})
        db.commit()
    except Exception as e:
        db.rollback()
        ck3_passed = "ck_payment_transactions_waiver_notes_required" in str(e).lower() or "check constraint" in str(e).lower()

    # Check 4: ON DELETE RESTRICT on service_requests
    ck4_passed = False
    try:
        db.execute(text("DELETE FROM service_requests WHERE id = :id"), {"id": sr1_data["id"]})
        db.commit()
    except Exception as e:
        db.rollback()
        ck4_passed = "fk_payment_transactions_service_request_id" in str(e).lower() or "foreign key" in str(e).lower()

    record("7e. PostgreSQL DB-Level CHECK Constraints & ON DELETE RESTRICT Enforced", (
        ck1_passed and ck2_passed and ck3_passed and ck4_passed
    ), "PostgreSQL Database Engine", 200, {
        "amount_positive_constraint": ck1_passed,
        "method_required_constraint": ck2_passed,
        "waiver_notes_required_constraint": ck3_passed,
        "on_delete_restrict_enforced": ck4_passed
    })

finally:
    db.close()

# Save structured summary to scratch directory
summary_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "live_verification_summary.json"))
with open(summary_path, "w", encoding="utf-8") as f:
    json.dump(results, f, indent=2)

print("\n=================================================================")
print(f"LIVE VERIFICATION COMPLETE: {sum(1 for r in results if r['status'] == 'PASS')} / {len(results)} PASSED")
print("=================================================================")
