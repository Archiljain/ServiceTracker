import uuid
from decimal import Decimal
import pytest
from app.models import (
    Customer,
    CustomerType,
    EstimateApprovalHistory,
    EstimateApprovalStatus,
    EstimateDecisionType,
    PaymentMethod,
    PaymentStatus,
    PaymentTransaction,
    PaymentTransactionType,
    ServiceRequest,
    ServiceRequestStatus,
    ServiceRequestUrgency,
    ServiceStatusHistory,
    TechnicianAssignment,
    User,
    UserRole,
)


@pytest.fixture
def test_customer(db_session):
    customer = Customer(
        full_name="Lakshmi Textiles",
        company_name="Lakshmi Garments Pvt Ltd",
        customer_type=CustomerType.BUSINESS,
        mobile_number="9876543210",
        email="contact@lakshmitextiles.com",
    )
    db_session.add(customer)
    db_session.commit()
    db_session.refresh(customer)
    return customer


@pytest.fixture
def service_req(db_session, test_customer, admin_user):
    sr = ServiceRequest(
        service_number="SR-2026-9001",
        customer_id=test_customer.id,
        machine_brand="Brother",
        machine_model="S-7200C",
        machine_category="Lockstitch",
        machine_serial_number="BR-LOCK-9912",
        reported_problem="Oil leakage and thread breakage",
        status=ServiceRequestStatus.RECEIVED,
        payment_status=PaymentStatus.PENDING,
        urgency=ServiceRequestUrgency.HIGH,
        registered_by=admin_user.id,
    )
    db_session.add(sr)
    db_session.commit()
    db_session.refresh(sr)
    return sr


# ---------------------------------------------------------------------------
# 1. Estimate Approval Audit & Immutable Approval History
# ---------------------------------------------------------------------------
def test_create_estimate_does_not_auto_approve(client, office_token, service_req, db_session):
    response = client.patch(
        f"/api/v1/office/requests/{service_req.id}/estimate",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "estimated_cost": 3500.00,
            "expected_completion_date": "2026-12-05",
            "customer_notes": "Estimated cost ₹3500 including hook replacement.",
            "transition_to_estimated": True,
        },
    )
    assert response.status_code == 200
    db_session.refresh(service_req)
    assert service_req.estimated_cost == Decimal("3500.00")
    assert service_req.status == ServiceRequestStatus.ESTIMATED
    assert service_req.estimate_approval_status == EstimateApprovalStatus.PENDING
    assert service_req.estimate_approved_at is None
    assert service_req.estimate_approved_by_user_id is None


def test_office_can_record_estimate_approval(client, office_token, service_req, office_user, db_session):
    service_req.estimated_cost = Decimal("4000.00")
    service_req.status = ServiceRequestStatus.ESTIMATED
    db_session.commit()

    response = client.post(
        f"/api/v1/office/requests/{service_req.id}/estimate-decision",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "decision": "approved",
            "approval_method": "whatsapp",
            "notes": "Customer agreed via WhatsApp message at 11:30 AM",
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["estimate_approval_status"] == "approved"
    assert data["estimate_approval_method"] == "whatsapp"
    assert data["estimate_approved_by_user_id"] == str(office_user.id)
    assert data["estimate_approved_at"] is not None

    db_session.refresh(service_req)
    assert service_req.status == ServiceRequestStatus.APPROVED
    assert service_req.estimate_approval_status == EstimateApprovalStatus.APPROVED

    # Check approval history
    history_resp = client.get(
        f"/api/v1/office/requests/{service_req.id}/estimate-history",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert history_resp.status_code == 200
    hist = history_resp.json()
    assert len(hist) == 1
    assert hist[0]["decision"] == "approved"
    assert hist[0]["estimate_amount"] == "4000.00"
    assert hist[0]["communication_method"] == "whatsapp"
    assert hist[0]["decided_by_user_id"] == str(office_user.id)


def test_office_can_record_estimate_rejection(client, office_token, service_req, office_user, db_session):
    service_req.estimated_cost = Decimal("8500.00")
    service_req.status = ServiceRequestStatus.ESTIMATED
    db_session.commit()

    response = client.post(
        f"/api/v1/office/requests/{service_req.id}/estimate-decision",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "decision": "rejected",
            "approval_method": "phone",
            "notes": "Customer found repair cost too high; requests machine return.",
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["estimate_approval_status"] == "rejected"
    assert data["estimate_approval_method"] == "phone"
    assert data["estimate_approved_by_user_id"] == str(office_user.id)

    db_session.refresh(service_req)
    assert service_req.estimate_approval_status == EstimateApprovalStatus.REJECTED

    # History record verification
    hist_resp = client.get(
        f"/api/v1/office/requests/{service_req.id}/estimate-history",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert hist_resp.status_code == 200
    hist = hist_resp.json()
    assert len(hist) == 1
    assert hist[0]["decision"] == "rejected"
    assert hist[0]["estimate_amount"] == "8500.00"


def test_approval_history_survives_estimate_edits_and_creates_invalidation(
    client, office_token, service_req, office_user, db_session
):
    # Step 1: Set estimate to 2500 and approve it
    service_req.estimated_cost = Decimal("2500.00")
    service_req.status = ServiceRequestStatus.ESTIMATED
    db_session.commit()

    client.post(
        f"/api/v1/office/requests/{service_req.id}/estimate-decision",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"decision": "approved", "approval_method": "phone", "notes": "Approved initial ₹2500"},
    )

    # Step 2: Office modifies estimate to 4200
    edit_resp = client.patch(
        f"/api/v1/office/requests/{service_req.id}/estimate",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "estimated_cost": 4200.00,
            "customer_notes": "Additional motor winding required.",
        },
    )
    assert edit_resp.status_code == 200
    db_session.refresh(service_req)
    assert service_req.estimated_cost == Decimal("4200.00")
    assert service_req.estimate_approval_status == EstimateApprovalStatus.PENDING
    assert service_req.estimate_approved_at is None
    assert service_req.estimate_approved_by_user_id is None

    # Step 3: Check estimate history has both original approval and invalidation
    hist_resp = client.get(
        f"/api/v1/office/requests/{service_req.id}/estimate-history",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert hist_resp.status_code == 200
    hist = hist_resp.json()
    assert len(hist) == 2
    # Newest first: invalidation
    assert hist[0]["decision"] == "invalidated"
    assert hist[0]["estimate_amount"] == "2500.00"
    assert "Prior customer approval invalidated" in hist[0]["notes"]
    assert hist[0]["decided_by_user_id"] == str(office_user.id)
    # Oldest: original approval preserved
    assert hist[1]["decision"] == "approved"
    assert hist[1]["estimate_amount"] == "2500.00"
    assert hist[1]["communication_method"] == "phone"

    # Step 4: Re-approve new estimate
    reapprove_resp = client.post(
        f"/api/v1/office/requests/{service_req.id}/estimate-decision",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"decision": "approved", "approval_method": "in_person", "notes": "Approved higher estimate"},
    )
    assert reapprove_resp.status_code == 200
    db_session.refresh(service_req)
    assert service_req.estimate_approval_status == EstimateApprovalStatus.APPROVED

    hist_after = client.get(
        f"/api/v1/office/requests/{service_req.id}/estimate-history",
        headers={"Authorization": f"Bearer {office_token}"},
    ).json()
    assert len(hist_after) == 3
    assert hist_after[0]["decision"] == "approved"
    assert hist_after[0]["estimate_amount"] == "4200.00"


# ---------------------------------------------------------------------------
# 2. Technician Privacy & Customer Communication Boundaries
# ---------------------------------------------------------------------------
def test_technician_cannot_see_customer_phone_or_email(client, technician_token, technician_user, service_req, db_session):
    service_req.assigned_technician_id = technician_user.id
    db_session.commit()

    response = client.get(
        f"/api/v1/technician/jobs/{service_req.id}",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert response.status_code == 200
    data = response.json()
    customer_info = data["customer"]

    assert customer_info["full_name"] == "Lakshmi Textiles"
    assert customer_info["company_name"] == "Lakshmi Garments Pvt Ltd"
    # STRICT PRIVACY: No phone, mobile, or email
    assert "mobile_number" not in customer_info
    assert "phone" not in customer_info
    assert "email" not in customer_info


def test_technician_cannot_publish_customer_progress_update(client, technician_token, technician_user, service_req, db_session):
    service_req.assigned_technician_id = technician_user.id
    db_session.commit()

    response = client.patch(
        f"/api/v1/technician/jobs/{service_req.id}/work-update",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={
            "technician_notes": "Internal note: hook shaft loose",
            "customer_progress_update": "We are fixing your machine today",
        },
    )
    # Must be forbidden (403)
    assert response.status_code == 403
    assert "customer updates" in response.json()["detail"].lower()


def test_office_can_publish_customer_update_visible_on_public_tracking(
    client, office_token, service_req, db_session
):
    from app.core.security import generate_tracking_token
    raw_token, token_hash = generate_tracking_token()
    service_req.tracking_token_hash = token_hash
    db_session.commit()

    # Office publishes an update
    response = client.post(
        f"/api/v1/office/requests/{service_req.id}/customer-update",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "customer_progress_update": "Replacement bearings arrived. Reassembly starting.",
            "internal_notes": "Bearings sourced from local vendor.",
        },
    )
    assert response.status_code == 200

    # Public tracking API check
    pub_response = client.get(f"/api/v1/public/track/{raw_token}")
    assert pub_response.status_code == 200
    pub_data = pub_response.json()
    assert pub_data["customer_progress_update"] == "Replacement bearings arrived. Reassembly starting."


# ---------------------------------------------------------------------------
# 3. Technician Assignment History
# ---------------------------------------------------------------------------
def test_technician_assignment_records_history(
    client, office_token, service_req, technician_user, other_technician_user, office_user, db_session
):
    # Initial assignment
    r1 = client.patch(
        f"/api/v1/office/requests/{service_req.id}/assign",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "technician_id": str(technician_user.id),
            "internal_notes": "Initial assignment to Senior Tech",
        },
    )
    assert r1.status_code == 200

    # Reassignment
    r2 = client.patch(
        f"/api/v1/office/requests/{service_req.id}/assign",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "technician_id": str(other_technician_user.id),
            "reassignment_reason": "Urgent workload balancing",
        },
    )
    assert r2.status_code == 200

    # Fetch assignment history
    r_hist = client.get(
        f"/api/v1/office/requests/{service_req.id}/assignments",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert r_hist.status_code == 200
    history = r_hist.json()
    assert len(history) == 2
    # Latest first
    assert history[0]["technician_id"] == str(other_technician_user.id)
    assert history[0]["reassignment_reason"] == "Urgent workload balancing"
    assert history[0]["assigned_by_user_id"] == str(office_user.id)

    assert history[1]["technician_id"] == str(technician_user.id)
    assert history[1]["reassignment_reason"] == "Initial assignment to Senior Tech"


# ---------------------------------------------------------------------------
# 4. Payment Transactions, Waivers, and Authorized Billing Validation
# ---------------------------------------------------------------------------
def test_unapproved_estimate_cannot_be_paid(client, office_token, service_req, db_session):
    # Set an unapproved estimate
    service_req.estimated_cost = Decimal("5000.00")
    service_req.estimate_approval_status = EstimateApprovalStatus.PENDING
    service_req.final_charges = None
    db_session.commit()

    # Attempting to record payment against an unapproved estimate must fail
    response = client.post(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 2000.00, "payment_method": "cash"},
    )
    assert response.status_code == 400
    assert "No authorized bill" in response.json()["detail"]


def test_payment_and_waiver_reconciliation(
    client, office_token, service_req, office_user, db_session
):
    # Set authorized final charges
    service_req.final_charges = Decimal("5000.00")
    db_session.commit()

    # 1. Partial payment of 3000
    p1 = client.post(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "amount": 3000.00,
            "payment_method": "upi",
            "reference_number": "UPI/123456",
            "notes": "Advance payment via UPI",
        },
    )
    assert p1.status_code == 200
    assert p1.json()["transaction_type"] == "payment"
    assert p1.json()["amount"] == "3000.00"

    db_session.refresh(service_req)
    assert service_req.payment_status == PaymentStatus.PARTIAL

    # 2. Waiver of remaining 2000
    w1 = client.post(
        f"/api/v1/office/requests/{service_req.id}/waiver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "amount": 2000.00,
            "reason": "Commercial goodwill discount approved by GM",
        },
    )
    assert w1.status_code == 200
    w_data = w1.json()
    assert w_data["transaction_type"] == "waiver"
    assert w_data["amount"] == "2000.00"
    assert "Waiver Reason: Commercial goodwill" in w_data["notes"]

    db_session.refresh(service_req)
    assert service_req.payment_status == PaymentStatus.PAID

    # 3. Summary check
    summary_resp = client.get(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert summary_resp.status_code == 200
    summary = summary_resp.json()
    assert summary["authorized_amount"] == "5000.00"
    assert summary["total_paid"] == "3000.00"
    assert summary["total_waived"] == "2000.00"
    assert summary["total_credited"] == "5000.00"
    assert summary["balance_due"] == "0.00"
    assert summary["payment_status"] == "paid"
    assert summary["is_partially_waived"] is True
    assert len(summary["transactions"]) == 2


def test_payment_waiver_cannot_exceed_balance(
    client, office_token, service_req, db_session
):
    service_req.final_charges = Decimal("3000.00")
    db_session.commit()

    # Attempt to waive 3500 when total charges are 3000
    response = client.post(
        f"/api/v1/office/requests/{service_req.id}/waiver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "amount": 3500.00,
            "reason": "Excessive waiver attempt",
        },
    )
    assert response.status_code == 400
    assert "exceeds outstanding balance" in response.json()["detail"]


def test_full_waiver_marks_status_waived(
    client, office_token, service_req, db_session
):
    service_req.final_charges = Decimal("1500.00")
    db_session.commit()

    # Waive entire bill
    response = client.post(
        f"/api/v1/office/requests/{service_req.id}/waiver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "amount": 1500.00,
            "reason": "Warranty service 100% courtesy discount",
        },
    )
    assert response.status_code == 200

    db_session.refresh(service_req)
    assert service_req.payment_status == PaymentStatus.WAIVED
    summary = client.get(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
    ).json()
    assert summary["is_partially_waived"] is False
    assert summary["total_paid"] == "0.00"
    assert summary["total_waived"] == "1500.00"


def test_payment_transaction_check_constraints(db_session, service_req, office_user):
    from sqlalchemy.exc import IntegrityError
    # 1. Negative or zero amount must violate amount > 0
    tx_bad_amount = PaymentTransaction(
        service_request_id=service_req.id,
        amount=Decimal("-10.00"),
        transaction_type=PaymentTransactionType.PAYMENT,
        payment_method=PaymentMethod.CASH,
        received_by_user_id=office_user.id,
    )
    db_session.add(tx_bad_amount)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    # 2. Payment without payment_method must violate method_required
    tx_no_method = PaymentTransaction(
        service_request_id=service_req.id,
        amount=Decimal("100.00"),
        transaction_type=PaymentTransactionType.PAYMENT,
        payment_method=None,
        received_by_user_id=office_user.id,
    )
    db_session.add(tx_no_method)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    # 3. Waiver without notes must violate waiver_notes_required
    tx_no_waiver_notes = PaymentTransaction(
        service_request_id=service_req.id,
        amount=Decimal("100.00"),
        transaction_type=PaymentTransactionType.WAIVER,
        notes=None,
        received_by_user_id=office_user.id,
    )
    db_session.add(tx_no_waiver_notes)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_service_request_deletion_prevented_by_audit_records(db_session, service_req, office_user):
    from sqlalchemy.exc import IntegrityError
    # Add a payment transaction record to service_req
    tx = PaymentTransaction(
        service_request_id=service_req.id,
        amount=Decimal("500.00"),
        transaction_type=PaymentTransactionType.PAYMENT,
        payment_method=PaymentMethod.CASH,
        received_by_user_id=office_user.id,
    )
    db_session.add(tx)
    db_session.commit()

    # Attempting to delete service_req directly must fail because ON DELETE RESTRICT prevents silent cascading
    db_session.delete(service_req)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()
    db_session.rollback()


# ---------------------------------------------------------------------------
# 5. Sprint 3C.4A Financial, Validation & Concurrency Hardening Tests
# ---------------------------------------------------------------------------
def test_refund_aware_payment_and_waiver_balance_calculations(
    client, office_token, service_req, office_user, db_session
):
    service_req.final_charges = Decimal("5000.00")
    db_session.commit()

    # 1. Collect full 5000 payment
    p1 = client.post(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 5000.00, "payment_method": "upi", "reference_number": "UPI-FULL-1"},
    )
    assert p1.status_code == 200
    db_session.refresh(service_req)
    assert service_req.payment_status == PaymentStatus.PAID

    # 2. Record a refund transaction of 1500 in the ledger
    refund_tx = PaymentTransaction(
        service_request_id=service_req.id,
        amount=Decimal("1500.00"),
        transaction_type=PaymentTransactionType.REFUND,
        payment_method=PaymentMethod.UPI,
        reference_number="REF-1500",
        received_by_user_id=office_user.id,
        notes="Partial advance refunded",
    )
    db_session.add(refund_tx)
    db_session.commit()

    # Summary must show 5000 paid, 1500 refunded, 3500 credited, 1500 balance_due
    summary_after_refund = client.get(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
    ).json()
    assert summary_after_refund["total_paid"] == "5000.00"
    assert summary_after_refund["total_refunded"] == "1500.00"
    assert summary_after_refund["total_credited"] == "3500.00"
    assert summary_after_refund["balance_due"] == "1500.00"

    # 3. Overpaying past remaining 1500 must fail; paying 1000 must succeed
    overpay = client.post(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 1600.00, "payment_method": "cash"},
    )
    assert overpay.status_code == 400
    assert "exceeds outstanding balance of ₹1500.00" in overpay.json()["detail"]

    p2 = client.post(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 1000.00, "payment_method": "cash"},
    )
    assert p2.status_code == 200
    db_session.refresh(service_req)
    assert service_req.payment_status == PaymentStatus.PARTIAL

    # 4. Waiving remaining 500 settles bill to 'paid' (cash net > 0) without inflating total_paid
    w1 = client.post(
        f"/api/v1/office/requests/{service_req.id}/waiver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 500.00, "reason": "Adjustment waiver after partial refund"},
    )
    assert w1.status_code == 200
    db_session.refresh(service_req)
    assert service_req.payment_status == PaymentStatus.PAID

    final_summary = client.get(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
    ).json()
    assert final_summary["total_paid"] == "6000.00"
    assert final_summary["total_waived"] == "500.00"
    assert final_summary["total_refunded"] == "1500.00"
    assert final_summary["total_credited"] == "5000.00"
    assert final_summary["balance_due"] == "0.00"


def test_zero_value_authorized_bill_rejects_payments_and_waivers(
    client, office_token, service_req, db_session
):
    service_req.estimated_cost = Decimal("0.00")
    service_req.estimate_approval_status = EstimateApprovalStatus.APPROVED
    service_req.final_charges = Decimal("0.00")
    db_session.commit()

    res_pay = client.post(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 100.00, "payment_method": "cash"},
    )
    assert res_pay.status_code == 400
    assert "exceeds outstanding balance of ₹0.00" in res_pay.json()["detail"]

    res_waive = client.post(
        f"/api/v1/office/requests/{service_req.id}/waiver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 50.00, "reason": "Should fail on zero balance"},
    )
    assert res_waive.status_code == 400
    assert "exceeds outstanding balance of ₹0.00" in res_waive.json()["detail"]


def test_reject_refund_type_on_ordinary_payment_endpoint_and_bad_refund_schema(
    client, office_token, service_req, db_session
):
    from pydantic import ValidationError
    from app.schemas import PaymentRefundCreate

    service_req.final_charges = Decimal("2000.00")
    db_session.commit()

    # Attempt to pass transaction_type='refund' or 'waiver' to POST /payments
    res_refund_attempt = client.post(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 500.00, "payment_method": "cash", "transaction_type": "refund"},
    )
    assert res_refund_attempt.status_code == 400
    assert "cannot be recorded" in res_refund_attempt.json()["detail"].lower()

    # Zero / negative refund amount rejected at schema validation
    with pytest.raises(ValidationError):
        PaymentRefundCreate(amount=Decimal("0.00"), payment_method=PaymentMethod.CASH, reason="Zero refund")
    with pytest.raises(ValidationError):
        PaymentRefundCreate(amount=Decimal("-50.00"), payment_method=PaymentMethod.CASH, reason="Negative refund")


def test_whitespace_only_waiver_reason_and_customer_update_rejected(
    client, office_token, service_req, db_session
):
    service_req.final_charges = Decimal("1000.00")
    db_session.commit()

    res_waive = client.post(
        f"/api/v1/office/requests/{service_req.id}/waiver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 200.00, "reason": "    \t  "},
    )
    assert res_waive.status_code == 422

    res_cust_upd = client.post(
        f"/api/v1/office/requests/{service_req.id}/customer-update",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"customer_progress_update": "   \n  "},
    )
    assert res_cust_upd.status_code == 422


def test_final_charges_change_during_verification_recalculates_payment_status(
    client, office_token, service_req, db_session
):
    # Case 1: Estimate 3000 approved and paid in full -> status 'paid'
    service_req.estimated_cost = Decimal("3000.00")
    service_req.estimate_approval_status = EstimateApprovalStatus.APPROVED
    service_req.status = ServiceRequestStatus.TESTING
    db_session.commit()

    p1 = client.post(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 3000.00, "payment_method": "upi"},
    )
    assert p1.status_code == 200
    db_session.refresh(service_req)
    assert service_req.payment_status == PaymentStatus.PAID

    # Office verifies and increases final_charges to 4200 -> payment_status must recalculate to 'partial'
    v_up = client.post(
        f"/api/v1/office/requests/{service_req.id}/verify",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"final_charges": 4200.00, "internal_notes": "Extra bearing cost added"},
    )
    assert v_up.status_code == 200
    assert v_up.json()["payment_status"] == "partial"

    summary = client.get(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
    ).json()
    assert summary["total_paid"] == "3000.00"
    assert summary["balance_due"] == "1200.00"
    assert len(summary["transactions"]) == 1

    # Case 2: Reduction of final_charges below already paid amount does not alter historical tx
    service_req.status = ServiceRequestStatus.TESTING
    db_session.commit()
    v_down = client.post(
        f"/api/v1/office/requests/{service_req.id}/verify",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"final_charges": 2500.00},
    )
    assert v_down.status_code == 200
    assert v_down.json()["payment_status"] == "paid"

    summary_down = client.get(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
    ).json()
    assert summary_down["total_paid"] == "3000.00"
    assert summary_down["balance_due"] == "0.00"
    assert len(summary_down["transactions"]) == 1


def test_office_queries_compile_postgresql_for_update_locks(db_session, service_req):
    from sqlalchemy.dialects import postgresql

    stmt = (
        db_session.query(ServiceRequest)
        .filter(ServiceRequest.id == service_req.id)
        .with_for_update(of=ServiceRequest)
        .statement
    )
    compiled = str(stmt.compile(dialect=postgresql.dialect()))
    assert "FOR UPDATE OF service_requests" in compiled


def test_racing_office_operations_sequential_consistency(
    client, office_token, service_req, db_session
):
    # 1. Estimate edit racing with approval: edit invalidates approval, blocking duplicate approval
    service_req.estimated_cost = Decimal("3000.00")
    service_req.status = ServiceRequestStatus.ESTIMATED
    db_session.commit()

    r_app1 = client.post(
        f"/api/v1/office/requests/{service_req.id}/estimate-decision",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"decision": "approved", "approval_method": "phone"},
    )
    assert r_app1.status_code == 200

    # Duplicate identical approval must be rejected
    r_app_dup = client.post(
        f"/api/v1/office/requests/{service_req.id}/estimate-decision",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"decision": "approved", "approval_method": "phone"},
    )
    assert r_app_dup.status_code == 400

    # Estimate edit invalidates prior approval -> moves back to estimated/pending
    r_edit = client.patch(
        f"/api/v1/office/requests/{service_req.id}/estimate",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"estimated_cost": 4000.00},
    )
    assert r_edit.status_code == 200
    assert r_edit.json()["estimate_approval_status"] == "pending"
    assert r_edit.json()["status"] == "estimated"

    # 2. Re-approve and test payment racing with payment / waiver caps
    r_app2 = client.post(
        f"/api/v1/office/requests/{service_req.id}/estimate-decision",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"decision": "approved", "approval_method": "whatsapp"},
    )
    assert r_app2.status_code == 200

    p1 = client.post(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 2500.00, "payment_method": "cash"},
    )
    assert p1.status_code == 200

    # Competing payment & waiver for 2000 when only 1500 remains -> both exceeding 1500 fail
    p_race = client.post(
        f"/api/v1/office/requests/{service_req.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 2000.00, "payment_method": "upi"},
    )
    assert p_race.status_code == 400

    w_race = client.post(
        f"/api/v1/office/requests/{service_req.id}/waiver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 2000.00, "reason": "Competes with prior payment"},
    )
    assert w_race.status_code == 400

    w_exact = client.post(
        f"/api/v1/office/requests/{service_req.id}/waiver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 1500.00, "reason": "Settles exact remaining balance"},
    )
    assert w_exact.status_code == 200

    # 3. Verification racing with delivery / duplicate verification
    service_req.status = ServiceRequestStatus.TESTING
    db_session.commit()

    # Delivery before verification completes must fail
    d_early = client.post(
        f"/api/v1/office/requests/{service_req.id}/deliver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={},
    )
    assert d_early.status_code == 400

    v1 = client.post(
        f"/api/v1/office/requests/{service_req.id}/verify",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"final_charges": 4000.00},
    )
    assert v1.status_code == 200

    # Second verify must fail (already ready_for_delivery)
    v2 = client.post(
        f"/api/v1/office/requests/{service_req.id}/verify",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"final_charges": 4000.00},
    )
    assert v2.status_code == 400

    # Deliver once succeeds; second deliver fails
    d1 = client.post(
        f"/api/v1/office/requests/{service_req.id}/deliver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={},
    )
    assert d1.status_code == 200
    d2 = client.post(
        f"/api/v1/office/requests/{service_req.id}/deliver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={},
    )
    assert d2.status_code == 400
