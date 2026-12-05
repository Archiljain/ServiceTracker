import uuid
from datetime import date, datetime, timezone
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
    User,
    UserRole,
)
from app.core.security import generate_tracking_token, get_password_hash


@pytest.fixture
def office_test_customer(db_session):
    cust = Customer(
        full_name="Sunil Gavaskar",
        mobile_number="9821033445",
        customer_type=CustomerType.INDIVIDUAL,
    )
    db_session.add(cust)
    db_session.commit()
    db_session.refresh(cust)
    return cust


@pytest.fixture
def inactive_technician_user(db_session):
    user = User(
        full_name="Inactive Tech",
        email="inactive.tech@test.com",
        phone="9876543299",
        password_hash=get_password_hash("Pass123"),
        role=UserRole.TECHNICIAN,
        is_active=False,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def sample_service_request(db_session, office_test_customer, admin_user, technician_user):
    _, token_hash = generate_tracking_token()
    sr = ServiceRequest(
        service_number="SR-2026-5001",
        customer_id=office_test_customer.id,
        machine_brand="Jack",
        machine_model="JK-T1900BS",
        machine_category="Electronic Bar Tacking",
        machine_serial_number="JK-T19-7711",
        reported_problem="Thread cutting failure",
        accessories_received="Work clamp, Bobbins",
        condition_notes="Clean body",
        status=ServiceRequestStatus.DIAGNOSING,
        payment_status=PaymentStatus.PENDING,
        urgency=ServiceRequestUrgency.HIGH,
        tracking_token_hash=token_hash,
        assigned_technician_id=technician_user.id,
        registered_by=admin_user.id,
    )
    db_session.add(sr)
    db_session.commit()
    db_session.refresh(sr)
    return sr


# ---------------------------------------------------------------------------
# 1. Office and Admin access
# ---------------------------------------------------------------------------
def test_office_and_admin_can_access_queue(client, office_token, admin_token, sample_service_request):
    res_office = client.get("/api/v1/office/queue", headers={"Authorization": f"Bearer {office_token}"})
    assert res_office.status_code == 200
    assert len(res_office.json()) >= 1

    res_admin = client.get("/api/v1/office/queue", headers={"Authorization": f"Bearer {admin_token}"})
    assert res_admin.status_code == 200
    assert len(res_admin.json()) >= 1


# ---------------------------------------------------------------------------
# 2. Technician access denied (Technician receives 403 on office endpoints)
# ---------------------------------------------------------------------------
def test_technician_access_denied_on_office_endpoints(client, technician_token, sample_service_request):
    res_q = client.get("/api/v1/office/queue", headers={"Authorization": f"Bearer {technician_token}"})
    assert res_q.status_code == 403

    res_techs = client.get("/api/v1/office/technicians", headers={"Authorization": f"Bearer {technician_token}"})
    assert res_techs.status_code == 403

    res_assign = client.patch(
        f"/api/v1/office/requests/{sample_service_request.id}/assign",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"technician_id": str(uuid.uuid4())},
    )
    assert res_assign.status_code == 403

    res_est = client.patch(
        f"/api/v1/office/requests/{sample_service_request.id}/estimate",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"estimated_cost": 2500.00},
    )
    assert res_est.status_code == 403

    res_verify = client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/verify",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={},
    )
    assert res_verify.status_code == 403

    res_deliver = client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/deliver",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={},
    )
    assert res_deliver.status_code == 403


# ---------------------------------------------------------------------------
# 3. Service queue filtering, searching, and sorting
# ---------------------------------------------------------------------------
def test_office_queue_searching_and_sorting(client, office_token, db_session, office_test_customer, admin_user):
    sr_urgent = ServiceRequest(
        service_number="SR-2026-5002",
        customer_id=office_test_customer.id,
        machine_brand="Brother",
        machine_model="KE-430FS",
        machine_category="Electronic Bar Tacking",
        machine_serial_number="BR-430-8888",
        reported_problem="Hook broken",
        status=ServiceRequestStatus.TESTING,
        payment_status=PaymentStatus.PAID,
        urgency=ServiceRequestUrgency.URGENT,
        registered_by=admin_user.id,
        created_at=datetime(2026, 11, 25, 10, 0, tzinfo=timezone.utc),
    )
    sr_normal = ServiceRequest(
        service_number="SR-2026-5003",
        customer_id=office_test_customer.id,
        machine_brand="Siruba",
        machine_model="747K",
        machine_category="Overlock",
        reported_problem="Thread snapping",
        status=ServiceRequestStatus.RECEIVED,
        payment_status=PaymentStatus.PENDING,
        urgency=ServiceRequestUrgency.NORMAL,
        registered_by=admin_user.id,
        created_at=datetime(2026, 11, 29, 12, 0, tzinfo=timezone.utc),
    )
    db_session.add_all([sr_urgent, sr_normal])
    db_session.commit()

    # Search by serial number
    res_search = client.get(
        "/api/v1/office/queue?search=BR-430-8888",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_search.status_code == 200
    assert len(res_search.json()) == 1
    assert res_search.json()[0]["service_number"] == "SR-2026-5002"

    # Filter by status and urgency
    res_filter = client.get(
        "/api/v1/office/queue?status=testing&urgency=urgent",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_filter.status_code == 200
    assert any(r["service_number"] == "SR-2026-5002" for r in res_filter.json())

    # Sort by urgency (urgent should be first)
    res_urgency_sort = client.get(
        "/api/v1/office/queue?sort_by=urgency",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_urgency_sort.status_code == 200
    urgencies = [r["urgency"] for r in res_urgency_sort.json()]
    assert urgencies[0] == "urgent"

    # Sort by oldest
    res_oldest = client.get(
        "/api/v1/office/queue?sort_by=oldest",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_oldest.status_code == 200
    items = res_oldest.json()
    assert items[0]["service_number"] == "SR-2026-5002"


# ---------------------------------------------------------------------------
# 4. View available active technicians
# ---------------------------------------------------------------------------
def test_list_active_technicians(client, office_token, technician_user, inactive_technician_user):
    response = client.get("/api/v1/office/technicians", headers={"Authorization": f"Bearer {office_token}"})
    assert response.status_code == 200
    techs = response.json()
    ids = [t["id"] for t in techs]
    assert str(technician_user.id) in ids
    # Inactive technician must NOT be returned
    assert str(inactive_technician_user.id) not in ids


# ---------------------------------------------------------------------------
# 5. Assign and reassign technician
# ---------------------------------------------------------------------------
def test_assign_and_reassign_technician(
    client, office_token, sample_service_request, other_technician_user
):
    # Reassign to other_technician_user
    response = client.patch(
        f"/api/v1/office/requests/{sample_service_request.id}/assign",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "technician_id": str(other_technician_user.id),
            "reassignment_reason": "Workload reallocation",
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["assigned_technician_id"] == str(other_technician_user.id)
    assert data["assigned_technician"]["full_name"] == other_technician_user.full_name


# ---------------------------------------------------------------------------
# 6. Reject invalid, inactive, or non-technician users
# ---------------------------------------------------------------------------
def test_reject_invalid_technician_assignment(
    client, office_token, sample_service_request, office_user, inactive_technician_user
):
    # Non-technician user (office role)
    res_office_user = client.patch(
        f"/api/v1/office/requests/{sample_service_request.id}/assign",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"technician_id": str(office_user.id)},
    )
    assert res_office_user.status_code == 400
    assert "technician role" in res_office_user.json()["detail"].lower()

    # Inactive technician user
    res_inactive = client.patch(
        f"/api/v1/office/requests/{sample_service_request.id}/assign",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"technician_id": str(inactive_technician_user.id)},
    )
    assert res_inactive.status_code == 400
    assert "inactive" in res_inactive.json()["detail"].lower()

    # Non-existent UUID
    res_404 = client.patch(
        f"/api/v1/office/requests/{sample_service_request.id}/assign",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"technician_id": str(uuid.uuid4())},
    )
    assert res_404.status_code == 404


# ---------------------------------------------------------------------------
# 7. Estimate management & status transition to 'estimated'
# ---------------------------------------------------------------------------
def test_estimate_creation_and_status_transition(client, office_token, sample_service_request, db_session):
    # sample_service_request is in DIAGNOSING status
    target_date = date(2026, 12, 5)
    response = client.patch(
        f"/api/v1/office/requests/{sample_service_request.id}/estimate",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "estimated_cost": 4200.50,
            "expected_completion_date": str(target_date),
            "customer_notes": "Estimated cost for cutter cam and labor is Rs 4,200.50.",
            "internal_notes": "Parts: 2800, Labor: 1400.50",
            "transition_to_estimated": True,
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert Decimal(str(data["estimated_cost"])) == Decimal("4200.50")
    assert data["approved_completion_date"] == str(target_date)
    assert data["status"] == "estimated"

    # Status history record must be created
    histories = data["status_history"]
    assert any(h["to_status"] == "estimated" for h in histories)


# ---------------------------------------------------------------------------
# 8. Negative or invalid monetary values rejected
# ---------------------------------------------------------------------------
def test_negative_monetary_values_rejected(client, office_token, sample_service_request):
    # Negative estimate
    res_neg_est = client.patch(
        f"/api/v1/office/requests/{sample_service_request.id}/estimate",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"estimated_cost": -500.00},
    )
    assert res_neg_est.status_code == 422

    # Negative final_charges on verify
    res_neg_verify = client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/verify",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"final_charges": -100.00},
    )
    assert res_neg_verify.status_code == 422

    # Zero or negative payment amount
    res_zero_pay = client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 0, "payment_method": "cash"},
    )
    assert res_zero_pay.status_code == 422

    res_neg_pay = client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": -100.00, "payment_method": "cash"},
    )
    assert res_neg_pay.status_code == 422

    # Zero or negative waiver amount
    res_neg_waiver = client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/waiver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": -50.00, "reason": "Invalid negative waiver"},
    )
    assert res_neg_waiver.status_code == 422


# ---------------------------------------------------------------------------
# 9. Office verification requires completed repair in 'testing' status
# ---------------------------------------------------------------------------
def test_verification_requires_testing_status(client, office_token, sample_service_request):
    # Currently in DIAGNOSING, cannot verify
    response = client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/verify",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"final_charges": 3500.00},
    )
    assert response.status_code == 400
    assert "testing" in response.json()["detail"].lower()


# ---------------------------------------------------------------------------
# 10. Successful office verification moves to 'ready_for_delivery'
# ---------------------------------------------------------------------------
def test_office_verification_success(client, office_token, sample_service_request, db_session, admin_user):
    # Transition to TESTING first
    sample_service_request.status = ServiceRequestStatus.TESTING
    db_session.commit()

    response = client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/verify",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "customer_progress_update": "Inspection passed. Machine is ready for collection.",
            "final_charges": 3800.00,
            "internal_notes": "Verified stitch quality on heavy fabric.",
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ready_for_delivery"
    assert data["verified_by_user_id"] is not None
    assert data["verified_at"] is not None
    assert Decimal(str(data["final_charges"])) == Decimal("3800.00")


# ---------------------------------------------------------------------------
# 11. Delivery requires ready_for_delivery status
# ---------------------------------------------------------------------------
def test_delivery_requires_ready_for_delivery(client, office_token, sample_service_request, db_session):
    # Attempting to deliver from DIAGNOSING
    res1 = client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/deliver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={},
    )
    assert res1.status_code == 400
    assert "ready_for_delivery" in res1.json()["detail"].lower()

    # Move to READY_FOR_DELIVERY
    sample_service_request.status = ServiceRequestStatus.READY_FOR_DELIVERY
    db_session.commit()

    # Deliver successfully
    res2 = client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/deliver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"customer_notes": "Handed over to Sunil Gavaskar in person."},
    )
    assert res2.status_code == 200
    assert res2.json()["status"] == "delivered"


# ---------------------------------------------------------------------------
# 12. Payment updates operate independently of repair status via ledger
# ---------------------------------------------------------------------------
def test_payment_update_independent_of_repair_status(client, office_token, sample_service_request, db_session):
    from app.models import EstimateApprovalStatus

    # Authorize an estimate of 4000 while keeping physical repair status in APPROVED/REPAIRING
    sample_service_request.estimated_cost = Decimal("4000.00")
    sample_service_request.estimate_approval_status = EstimateApprovalStatus.APPROVED
    sample_service_request.status = ServiceRequestStatus.REPAIRING
    db_session.commit()

    assert sample_service_request.payment_status == PaymentStatus.PENDING

    # Record partial payment via ledger endpoint
    res_partial = client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 1500.00, "payment_method": "upi", "reference_number": "UPI-IND-1"},
    )
    assert res_partial.status_code == 200
    db_session.refresh(sample_service_request)
    assert sample_service_request.payment_status == PaymentStatus.PARTIAL
    # Repair status remains REPAIRING
    assert sample_service_request.status == ServiceRequestStatus.REPAIRING

    # Record remaining payment
    res_paid = client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/payments",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"amount": 2500.00, "payment_method": "cash"},
    )
    assert res_paid.status_code == 200
    db_session.refresh(sample_service_request)
    assert sample_service_request.payment_status == PaymentStatus.PAID
    # Still in REPAIRING, not automatically marked ready/delivered
    assert sample_service_request.status == ServiceRequestStatus.REPAIRING


def test_legacy_payment_bypass_retired(client, office_token, technician_token, sample_service_request, db_session):
    original_payment_status = sample_service_request.payment_status
    original_final_charges = sample_service_request.final_charges

    # Office/admin calls receive 410 Gone and do not mutate records
    res = client.patch(
        f"/api/v1/office/requests/{sample_service_request.id}/payment",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"payment_status": "paid", "final_charges": 9999.00},
    )
    assert res.status_code == 410
    assert "retired" in res.json()["detail"].lower()

    db_session.refresh(sample_service_request)
    assert sample_service_request.payment_status == original_payment_status
    assert sample_service_request.final_charges == original_final_charges

    # Technician still forbidden (403) and unauthenticated rejected (401)
    res_tech = client.patch(
        f"/api/v1/office/requests/{sample_service_request.id}/payment",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"payment_status": "paid"},
    )
    assert res_tech.status_code == 403

    res_unauth = client.patch(
        f"/api/v1/office/requests/{sample_service_request.id}/payment",
        json={"payment_status": "paid"},
    )
    assert res_unauth.status_code == 401


# ---------------------------------------------------------------------------
# 13. Status history created correctly and remains immutable
# ---------------------------------------------------------------------------
def test_status_history_integrity_on_office_transitions(
    client, office_token, sample_service_request, db_session
):
    sample_service_request.status = ServiceRequestStatus.TESTING
    db_session.commit()

    # Verify
    client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/verify",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"internal_notes": "Quality audit passed"},
    )
    # Deliver
    client.post(
        f"/api/v1/office/requests/{sample_service_request.id}/deliver",
        headers={"Authorization": f"Bearer {office_token}"},
        json={"internal_notes": "Customer signed delivery slip"},
    )

    histories = (
        db_session.query(ServiceStatusHistory)
        .filter(ServiceStatusHistory.service_request_id == sample_service_request.id)
        .order_by(ServiceStatusHistory.created_at.asc())
        .all()
    )
    statuses = [(h.from_status, h.to_status) for h in histories]
    assert (ServiceRequestStatus.TESTING, ServiceRequestStatus.READY_FOR_DELIVERY) in statuses
    assert (ServiceRequestStatus.READY_FOR_DELIVERY, ServiceRequestStatus.DELIVERED) in statuses


# ---------------------------------------------------------------------------
# 14. Internal notes never appear in public tracking
# ---------------------------------------------------------------------------
def test_internal_office_notes_hidden_from_public(client, sample_service_request, db_session):
    raw_token, token_hash = generate_tracking_token()
    sample_service_request.tracking_token_hash = token_hash
    sample_service_request.status = ServiceRequestStatus.READY_FOR_DELIVERY

    secret_history = ServiceStatusHistory(
        service_request_id=sample_service_request.id,
        from_status=ServiceRequestStatus.TESTING,
        to_status=ServiceRequestStatus.READY_FOR_DELIVERY,
        internal_notes="Confidential: Customer complained about pricing earlier, handled with waiver.",
        customer_visible_notes="Machine is ready for collection.",
    )
    db_session.add(secret_history)
    db_session.commit()

    # Check public endpoint
    pub_res = client.get(f"/api/v1/public/track/{raw_token}")
    assert pub_res.status_code == 200
    assert "Customer complained about pricing" not in pub_res.text
    assert "internal_notes" not in pub_res.text
    assert "Machine is ready for collection." in pub_res.text


# ---------------------------------------------------------------------------
# 15. Unauthorized requests rejected (returns 401)
# ---------------------------------------------------------------------------
def test_unauthorized_office_requests_rejected(client, sample_service_request):
    res_q = client.get("/api/v1/office/queue")
    assert res_q.status_code == 401

    res_assign = client.patch(f"/api/v1/office/requests/{sample_service_request.id}/assign", json={})
    assert res_assign.status_code == 401
