import uuid
from decimal import Decimal
import pytest
from app.models import (
    Customer,
    CustomerType,
    PaymentStatus,
    ServiceRequest,
    ServiceRequestStatus,
    ServiceRequestUrgency,
    ServiceStatusHistory,
)


@pytest.fixture
def tech_customer(db_session):
    customer = Customer(
        full_name="Ravi Chandran",
        mobile_number="9841022334",
        customer_type=CustomerType.INDIVIDUAL,
    )
    db_session.add(customer)
    db_session.commit()
    db_session.refresh(customer)
    return customer


@pytest.fixture
def assigned_job(db_session, technician_user, tech_customer, admin_user):
    sr = ServiceRequest(
        service_number="SR-2026-1001",
        customer_id=tech_customer.id,
        machine_brand="Juki",
        machine_model="LU-1509N",
        machine_category="Heavy Duty Walking Foot",
        machine_serial_number="JK-WALK-8812",
        reported_problem="Skipping stitches on heavy upholstery leather",
        accessories_received="Leather foot, Spare bobbins",
        condition_notes="Needle plate marked",
        status=ServiceRequestStatus.RECEIVED,
        payment_status=PaymentStatus.PENDING,
        urgency=ServiceRequestUrgency.HIGH,
        assigned_technician_id=technician_user.id,
        registered_by=admin_user.id,
    )
    db_session.add(sr)
    db_session.commit()
    db_session.refresh(sr)
    return sr


# ---------------------------------------------------------------------------
# 1. Technician can retrieve their assigned job queue
# ---------------------------------------------------------------------------
def test_technician_can_retrieve_assigned_queue(client, technician_token, assigned_job):
    response = client.get(
        "/api/v1/technician/jobs/",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert response.status_code == 200
    data = response.json()
    assert len(data) >= 1
    job = next(j for j in data if j["id"] == str(assigned_job.id))
    assert job["service_number"] == "SR-2026-1001"
    assert job["customer_name"] == "Ravi Chandran"
    assert job["machine_brand"] == "Juki"
    assert job["machine_model"] == "LU-1509N"
    assert job["urgency"] == "high"
    assert job["status"] == "received"
    # Ensure no financial/payment leak
    assert "payment_status" not in job
    assert "estimated_cost" not in job


# ---------------------------------------------------------------------------
# 2. Technician cannot see another technician's jobs
# ---------------------------------------------------------------------------
def test_technician_cannot_see_other_technician_jobs(
    client, other_technician_token, assigned_job
):
    response = client.get(
        "/api/v1/technician/jobs/",
        headers={"Authorization": f"Bearer {other_technician_token}"},
    )
    assert response.status_code == 200
    data = response.json()
    assert all(j["id"] != str(assigned_job.id) for j in data)


# ---------------------------------------------------------------------------
# 3. Technician can access unassigned jobs in queue
# ---------------------------------------------------------------------------
def test_technician_can_access_unassigned_jobs(
    client, technician_token, other_technician_token, tech_customer, admin_user, db_session
):
    unassigned_sr = ServiceRequest(
        service_number="SR-2026-1002",
        customer_id=tech_customer.id,
        machine_brand="Brother",
        machine_model="S-7300A",
        machine_category="Lockstitch",
        reported_problem="E03 Motor Error",
        status=ServiceRequestStatus.RECEIVED,
        payment_status=PaymentStatus.PENDING,
        assigned_technician_id=None,  # Unassigned
        registered_by=admin_user.id,
    )
    db_session.add(unassigned_sr)
    db_session.commit()

    response = client.get(
        "/api/v1/technician/jobs/",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert response.status_code == 200
    data = response.json()
    matched = [j for j in data if j["id"] == str(unassigned_sr.id)]
    assert len(matched) == 1
    assert matched[0]["is_assigned_to_me"] is False

    # Cannot view details before claiming
    detail_before = client.get(
        f"/api/v1/technician/jobs/{unassigned_sr.id}",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert detail_before.status_code == 404

    # Claim ("Take Job") assigns it to the technician
    claim_res = client.post(
        f"/api/v1/technician/jobs/{unassigned_sr.id}/claim",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert claim_res.status_code == 200
    assert claim_res.json()["is_assigned_to_me"] is True

    # Now technician can view details
    detail_after = client.get(
        f"/api/v1/technician/jobs/{unassigned_sr.id}",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert detail_after.status_code == 200

    # Another technician cannot claim an already-taken job
    other_claim = client.post(
        f"/api/v1/technician/jobs/{unassigned_sr.id}/claim",
        headers={"Authorization": f"Bearer {other_technician_token}"},
    )
    assert other_claim.status_code == 409


# ---------------------------------------------------------------------------
# 4. Technician can retrieve their own job details
# ---------------------------------------------------------------------------
def test_technician_can_retrieve_own_job_details(client, technician_token, assigned_job):
    response = client.get(
        f"/api/v1/technician/jobs/{assigned_job.id}",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert response.status_code == 200
    detail = response.json()
    assert detail["id"] == str(assigned_job.id)
    assert detail["service_number"] == "SR-2026-1001"
    assert detail["customer"]["full_name"] == "Ravi Chandran"
    assert "mobile_number" not in detail["customer"]
    assert "email" not in detail["customer"]
    assert detail["accessories_received"] == "Leather foot, Spare bobbins"
    assert detail["condition_notes"] == "Needle plate marked"
    assert "tracking_token_hash" not in detail
    assert "payment_status" not in detail


# ---------------------------------------------------------------------------
# 5. Technician cannot retrieve another technician's job details (returns 404)
# ---------------------------------------------------------------------------
def test_technician_cannot_retrieve_other_technician_job_details(
    client, other_technician_token, assigned_job
):
    response = client.get(
        f"/api/v1/technician/jobs/{assigned_job.id}",
        headers={"Authorization": f"Bearer {other_technician_token}"},
    )
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


# ---------------------------------------------------------------------------
# 6. Technician can update diagnosis notes
# ---------------------------------------------------------------------------
def test_technician_can_update_diagnosis_notes(client, technician_token, assigned_job):
    response = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"diagnosis_notes": "Hook timing shifted 1.5mm forward. Needle bar height incorrect."},
    )
    assert response.status_code == 200
    detail = response.json()
    assert "Hook timing shifted" in detail["technician_notes"]


# ---------------------------------------------------------------------------
# 7. Technician can update repair notes
# ---------------------------------------------------------------------------
def test_technician_can_update_repair_notes(client, technician_token, assigned_job):
    response = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"technician_notes": "Realigned rotary hook, reset needle bar clearance to 0.05mm."},
    )
    assert response.status_code == 200
    detail = response.json()
    assert detail["technician_notes"] == "Realigned rotary hook, reset needle bar clearance to 0.05mm."


# ---------------------------------------------------------------------------
# 8. Technician can update required parts
# ---------------------------------------------------------------------------
def test_technician_can_update_required_parts(client, technician_token, assigned_job):
    parts = [
        {"part_number": "B1830-127-0A0", "part_name": "Rotary Hook Assembly", "qty": 1},
        {"part_number": "110-28008", "part_name": "Tension Spring", "qty": 2},
    ]
    response = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"required_parts": parts},
    )
    assert response.status_code == 200
    detail = response.json()
    assert len(detail["required_parts"]) == 2
    assert detail["required_parts"][0]["part_name"] == "Rotary Hook Assembly"


# ---------------------------------------------------------------------------
# 9. Technician can make valid status transitions
# ---------------------------------------------------------------------------
def test_technician_valid_status_transitions(client, technician_token, assigned_job):
    # Transition 1: received -> diagnosing
    r1 = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "diagnosing", "diagnosis_notes": "Beginning machine inspection"},
    )
    assert r1.status_code == 200
    assert r1.json()["status"] == "diagnosing"

    # Transition 2: diagnosing -> waiting_parts
    r2 = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "waiting_parts", "technician_notes": "Waiting for gear delivery"},
    )
    assert r2.status_code == 200
    assert r2.json()["status"] == "waiting_parts"

    # Transition 3: waiting_parts -> repairing
    r3 = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "repairing", "technician_notes": "Parts received, installing"},
    )
    assert r3.status_code == 200
    assert r3.json()["status"] == "repairing"

    # Transition 4: repairing -> testing
    r4 = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "testing", "technician_notes": "Running test seams on heavy denim"},
    )
    assert r4.status_code == 200
    assert r4.json()["status"] == "testing"


# ---------------------------------------------------------------------------
# 10. Invalid status transitions are rejected (e.g. received -> waiting_parts)
# ---------------------------------------------------------------------------
def test_technician_invalid_status_transitions_rejected(
    client, technician_token, assigned_job
):
    # assigned_job is currently 'received'. Attempting jump to 'waiting_parts' is invalid
    response = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "waiting_parts"},
    )
    assert response.status_code == 400
    assert "Invalid status transition" in response.json()["detail"]


# ---------------------------------------------------------------------------
# 11. Technician can mark jobs ready for delivery
# ---------------------------------------------------------------------------
def test_technician_can_mark_ready_for_delivery(client, technician_token, assigned_job):
    response = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "ready_for_delivery"},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "ready_for_delivery"


# ---------------------------------------------------------------------------
# 12. Technician can mark jobs delivered (and cannot cancel -> 403)
# ---------------------------------------------------------------------------
def test_technician_can_mark_delivered_and_cannot_cancel(client, technician_token, assigned_job):
    response = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "delivered"},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "delivered"

    cancel_res = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "cancelled"},
    )
    assert cancel_res.status_code == 403


# ---------------------------------------------------------------------------
# 13. Technician cannot change payment status (returns 403)
# ---------------------------------------------------------------------------
def test_technician_cannot_change_payment_status(client, technician_token, assigned_job):
    response = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"payment_status": "paid", "technician_notes": "Trying to mark paid"},
    )
    assert response.status_code == 403
    assert "payment status" in response.json()["detail"].lower()


# ---------------------------------------------------------------------------
# 14. Technician cannot change estimates or final charges (returns 403)
# ---------------------------------------------------------------------------
def test_technician_cannot_change_estimates_or_charges(
    client, technician_token, assigned_job
):
    response = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"estimated_cost": 5000.00, "final_charges": 6000.00},
    )
    assert response.status_code == 403
    assert "financial" in response.json()["detail"].lower()


# ---------------------------------------------------------------------------
# 15. Technician cannot reassign jobs (returns 403)
# ---------------------------------------------------------------------------
def test_technician_cannot_reassign_jobs(
    client, technician_token, assigned_job, other_technician_user
):
    response = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"assigned_technician_id": str(other_technician_user.id)},
    )
    assert response.status_code == 403
    assert "assignment" in response.json()["detail"].lower()


# ---------------------------------------------------------------------------
# 16. Every status change creates an immutable history record
# ---------------------------------------------------------------------------
def test_status_change_creates_history_record(
    client, technician_token, assigned_job, db_session
):
    initial_history_count = (
        db_session.query(ServiceStatusHistory)
        .filter(ServiceStatusHistory.service_request_id == assigned_job.id)
        .count()
    )

    response = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={
            "status": "diagnosing",
            "technician_notes": "Beginning diagnosis",
        },
    )
    assert response.status_code == 200

    new_history = (
        db_session.query(ServiceStatusHistory)
        .filter(ServiceStatusHistory.service_request_id == assigned_job.id)
        .order_by(ServiceStatusHistory.created_at.desc())
        .first()
    )
    assert new_history is not None
    assert new_history.from_status == ServiceRequestStatus.RECEIVED
    assert new_history.to_status == ServiceRequestStatus.DIAGNOSING
    assert new_history.internal_notes == "Beginning diagnosis"
    assert new_history.customer_visible_notes is None


# ---------------------------------------------------------------------------
# 17. Notes-only updates do not create false history records
# ---------------------------------------------------------------------------
def test_notes_only_update_does_not_create_false_history(
    client, technician_token, assigned_job, db_session
):
    initial_history_count = (
        db_session.query(ServiceStatusHistory)
        .filter(ServiceStatusHistory.service_request_id == assigned_job.id)
        .count()
    )

    # Update notes only, no status field
    r1 = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"technician_notes": "Cleaning lint from feed dog area"},
    )
    assert r1.status_code == 200

    # Update with identical status
    r2 = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "received", "technician_notes": "Inspecting belts"},
    )
    assert r2.status_code == 200

    final_history_count = (
        db_session.query(ServiceStatusHistory)
        .filter(ServiceStatusHistory.service_request_id == assigned_job.id)
        .count()
    )
    assert final_history_count == initial_history_count, "Notes-only updates must not create history records"


# ---------------------------------------------------------------------------
# 18. Failed updates do not partially commit
# ---------------------------------------------------------------------------
def test_failed_update_does_not_partially_commit(
    client, technician_token, assigned_job, db_session
):
    original_notes = assigned_job.technician_notes

    # Send an update with valid notes BUT forbidden status
    response = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={
            "technician_notes": "Malicious or invalid update notes",
            "status": "cancelled",  # Forbidden for technician
        },
    )
    assert response.status_code == 403

    db_session.refresh(assigned_job)
    assert assigned_job.status == ServiceRequestStatus.RECEIVED
    assert assigned_job.technician_notes == original_notes


# ---------------------------------------------------------------------------
# 19. Office/admin users cannot access technician-only endpoints
# ---------------------------------------------------------------------------
def test_office_admin_cannot_access_technician_endpoints(
    client, office_token, admin_token, assigned_job
):
    # Office token
    res_off_q = client.get(
        "/api/v1/technician/jobs/",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_off_q.status_code == 403

    res_off_d = client.get(
        f"/api/v1/technician/jobs/{assigned_job.id}",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_off_d.status_code == 403

    # Admin token
    res_adm_q = client.get(
        "/api/v1/technician/jobs/",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res_adm_q.status_code == 403


# ---------------------------------------------------------------------------
# 20. Unauthenticated requests are rejected (returns 401)
# ---------------------------------------------------------------------------
def test_unauthenticated_requests_rejected(client, assigned_job):
    res_q = client.get("/api/v1/technician/jobs/")
    assert res_q.status_code == 401

    res_d = client.get(f"/api/v1/technician/jobs/{assigned_job.id}")
    assert res_d.status_code == 401

    res_patch = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        json={"technician_notes": "Unauthorized note"},
    )
    assert res_patch.status_code == 401


# ---------------------------------------------------------------------------
# 21. Privacy hardening: sensitive customer, financial, and office fields absent
# ---------------------------------------------------------------------------
def test_technician_responses_exclude_all_sensitive_fields(
    client, technician_token, office_token, technician_user, admin_user, db_session
):
    from app.models import Branch

    branch = Branch(
        branch_name="Peenya Workshop",
        address="Plot 42, Peenya Industrial Area, Bengaluru",
        is_active=True,
    )
    db_session.add(branch)
    db_session.commit()
    db_session.refresh(branch)

    cust = Customer(
        full_name="Sensitive Privacy Customer",
        mobile_number="9988776655",
        email="privacy.check@factory.example",
        company_name="Privacy Industrial Co",
        customer_type=CustomerType.BUSINESS,
    )
    db_session.add(cust)
    db_session.commit()
    db_session.refresh(cust)

    sr = ServiceRequest(
        service_number="SR-2026-9901",
        customer_id=cust.id,
        branch_id=branch.id,
        machine_brand="Brother",
        machine_model="KE-430F",
        machine_category="Bartacking",
        reported_problem="Thread trimmer solenoid jammed",
        status=ServiceRequestStatus.DIAGNOSING,
        payment_status=PaymentStatus.PARTIAL,
        estimated_cost=Decimal("4500.00"),
        final_charges=Decimal("4800.00"),
        tracking_token_hash="secret-tracking-hash-9901",
        assigned_technician_id=technician_user.id,
        registered_by=admin_user.id,
        verified_by_user_id=admin_user.id,
    )
    db_session.add(sr)
    db_session.commit()
    db_session.refresh(sr)

    sensitive_keys = {
        "mobile_number",
        "phone",
        "email",
        "address",
        "estimated_cost",
        "final_charges",
        "payment_status",
        "payment_transactions",
        "estimate_approval_status",
        "estimate_approval_notes",
        "estimate_approved_at",
        "estimate_approved_by_user_id",
        "tracking_token_hash",
        "registered_by",
        "verified_by_user_id",
        "verified_at",
        "approved_completion_date",
    }

    # 1. Queue endpoint check
    q_resp = client.get(
        "/api/v1/technician/jobs/",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert q_resp.status_code == 200
    q_item = next(j for j in q_resp.json() if j["id"] == str(sr.id))
    assert not (sensitive_keys & set(q_item.keys()))
    q_text = q_resp.text
    assert "9988776655" not in q_text
    assert "privacy.check@factory.example" not in q_text
    assert "Peenya Industrial Area" not in q_text
    assert "secret-tracking-hash-9901" not in q_text

    # 2. Detail endpoint check
    d_resp = client.get(
        f"/api/v1/technician/jobs/{sr.id}",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert d_resp.status_code == 200
    detail = d_resp.json()
    assert set(detail["customer"].keys()) == {"full_name", "company_name"}
    assert detail["customer"]["full_name"] == "Sensitive Privacy Customer"
    assert detail["customer"]["company_name"] == "Privacy Industrial Co"
    assert not (sensitive_keys & set(detail.keys()))
    d_text = d_resp.text
    assert "9988776655" not in d_text
    assert "privacy.check@factory.example" not in d_text
    assert "Peenya Industrial Area" not in d_text
    assert "secret-tracking-hash-9901" not in d_text

    # 3. Office still retains authorized customer contact and financial details
    off_cust_resp = client.get(
        f"/api/v1/customers/{cust.id}",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert off_cust_resp.status_code == 200
    off_cust = off_cust_resp.json()
    assert off_cust["mobile_number"] == "9988776655"
    assert off_cust["email"] == "privacy.check@factory.example"

    off_sr_resp = client.get(
        f"/api/v1/service-requests/{sr.id}",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert off_sr_resp.status_code == 200
    off_sr = off_sr_resp.json()
    assert off_sr["customer"]["mobile_number"] == "9988776655"
    assert off_sr["customer"]["email"] == "privacy.check@factory.example"
    assert off_sr["payment_status"] == "partial"
    assert off_sr["estimated_cost"] == "4500.00"


# ---------------------------------------------------------------------------
# 22. Estimate approval gating in technician workflow state machine (Sprint 3C.4A)
# ---------------------------------------------------------------------------
def test_technician_approved_estimate_can_transition_to_repairing(
    client, technician_token, office_token, assigned_job, db_session
):
    # Move received -> diagnosing
    r_diag = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "diagnosing", "diagnosis_notes": "Checking gear box"},
    )
    assert r_diag.status_code == 200

    # Office prepares estimate -> status becomes 'estimated'
    r_est = client.patch(
        f"/api/v1/office/requests/{assigned_job.id}/estimate",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"estimated_cost": 3200.00, "transition_to_estimated": True},
    )
    assert r_est.status_code == 200
    assert r_est.json()["status"] == "estimated"

    # Office records customer approval -> status becomes 'approved'
    r_app = client.post(
        f"/api/v1/office/requests/{assigned_job.id}/estimate-decision",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"decision": "approved", "approval_method": "phone"},
    )
    assert r_app.status_code == 200
    assert r_app.json()["status"] == "approved"

    # Technician moves approved -> repairing (must succeed)
    r_rep = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "repairing", "technician_notes": "Customer approved, replacing gears"},
    )
    assert r_rep.status_code == 200
    assert r_rep.json()["status"] == "repairing"


def test_technician_pending_estimate_cannot_progress_to_repairing(
    client, technician_token, office_token, assigned_job, db_session
):
    from app.models import EstimateApprovalStatus

    # 1. Job is diagnosing -> office sets estimate (status='estimated', approval='pending')
    assigned_job.status = ServiceRequestStatus.DIAGNOSING
    db_session.commit()

    r_est = client.patch(
        f"/api/v1/office/requests/{assigned_job.id}/estimate",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"estimated_cost": 4100.00, "transition_to_estimated": True},
    )
    assert r_est.status_code == 200

    r_try_rep = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "repairing"},
    )
    assert r_try_rep.status_code == 400
    assert "approval" in r_try_rep.json()["detail"].lower()

    # 2. Even if status stays 'diagnosing' (transition_to_estimated=False) with an estimate pending, repairing is blocked
    assigned_job.status = ServiceRequestStatus.DIAGNOSING
    assigned_job.estimate_approval_status = EstimateApprovalStatus.PENDING
    db_session.commit()

    r_try_diag_rep = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "repairing"},
    )
    assert r_try_diag_rep.status_code == 400
    assert "approval" in r_try_diag_rep.json()["detail"].lower()

    # 3. Even if status was previously 'approved', editing estimate resets approval to 'pending' -> blocked!
    assigned_job.status = ServiceRequestStatus.APPROVED
    assigned_job.estimate_approval_status = EstimateApprovalStatus.PENDING
    db_session.commit()

    r_try_invalidated = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "repairing"},
    )
    assert r_try_invalidated.status_code == 400


def test_technician_rejected_estimate_blocks_repair_progression(
    client, technician_token, office_token, assigned_job, db_session
):
    # Setup estimate and reject it
    client.patch(
        f"/api/v1/office/requests/{assigned_job.id}/estimate",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"estimated_cost": 7500.00, "transition_to_estimated": True},
    )
    r_rej = client.post(
        f"/api/v1/office/requests/{assigned_job.id}/estimate-decision",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"decision": "rejected", "approval_method": "phone", "notes": "Too expensive"},
    )
    assert r_rej.status_code == 200

    # Rejected estimate -> repairing: rejected
    r_rep = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "repairing"},
    )
    assert r_rep.status_code == 400
    assert "rejected" in r_rep.json()["detail"].lower()

    # Rejected estimate -> waiting_parts: rejected
    r_parts = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "waiting_parts"},
    )
    assert r_parts.status_code == 400
    assert "rejected" in r_parts.json()["detail"].lower()

    # Even if status were 'diagnosing' or 'waiting_parts' when rejected, progression is blocked
    assigned_job.status = ServiceRequestStatus.DIAGNOSING
    db_session.commit()
    r_diag_rep = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "repairing"},
    )
    assert r_diag_rep.status_code == 400

    assigned_job.status = ServiceRequestStatus.REPAIRING
    db_session.commit()
    r_test = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "testing"},
    )
    assert r_test.status_code == 400


def test_technician_cannot_verify_or_deliver_approved_job(
    client, technician_token, office_token, assigned_job, db_session
):
    from app.models import EstimateApprovalStatus

    assigned_job.estimated_cost = Decimal("2000.00")
    assigned_job.estimate_approval_status = EstimateApprovalStatus.APPROVED
    assigned_job.status = ServiceRequestStatus.TESTING
    db_session.commit()

    # Technician cannot cancel job (403)
    r_cancel = client.patch(
        f"/api/v1/technician/jobs/{assigned_job.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"status": "cancelled"},
    )
    assert r_cancel.status_code == 403

    # Technician cannot call office /verify (403)
    r_verify = client.post(
        f"/api/v1/office/requests/{assigned_job.id}/verify",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={},
    )
    assert r_verify.status_code == 403


def test_one_technician_one_job_and_diagnosis_estimate(
    client, technician_token, tech_customer, admin_user, db_session
):
    # Job 1 assigned to technician (in received status)
    job1 = ServiceRequest(
        service_number="SRV-2026-12-9001",
        customer_id=tech_customer.id,
        machine_brand="Juki",
        machine_model="DDL-8700",
        machine_category="Lockstitch",
        reported_problem="Oil leak",
        status=ServiceRequestStatus.RECEIVED,
        payment_status=PaymentStatus.PENDING,
        assigned_technician_id=None,
        registered_by=admin_user.id,
    )
    job2 = ServiceRequest(
        service_number="SRV-2026-12-9002",
        customer_id=tech_customer.id,
        machine_brand="Brother",
        machine_model="S-7200C",
        machine_category="Lockstitch",
        reported_problem="Motor noise",
        status=ServiceRequestStatus.RECEIVED,
        payment_status=PaymentStatus.PENDING,
        assigned_technician_id=None,
        registered_by=admin_user.id,
    )
    db_session.add_all([job1, job2])
    db_session.commit()

    # Claim job1 succeeds
    c1 = client.post(
        f"/api/v1/technician/jobs/{job1.id}/claim",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert c1.status_code == 200

    # Claim job2 while job1 is ongoing fails with 409 Conflict
    c2 = client.post(
        f"/api/v1/technician/jobs/{job2.id}/claim",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert c2.status_code == 409

    # Submit diagnosis + parts + estimate on job1
    diag = client.post(
        f"/api/v1/technician/jobs/{job1.id}/diagnosis-estimate",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={
            "diagnosis_notes": "Oil seal damaged",
            "required_parts": [{"part_name": "Oil Seal", "qty": 2}],
            "estimated_cost": 1200,
        },
    )
    assert diag.status_code == 200
    assert diag.json()["status"] == "estimated"
    from app.models import EstimateApprovalStatus
    db_session.refresh(job1)
    assert float(job1.estimated_cost) == 1200.0
    assert job1.estimate_approval_status == EstimateApprovalStatus.PENDING
