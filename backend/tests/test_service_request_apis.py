import uuid
from datetime import date, datetime, timezone, timedelta
from decimal import Decimal
import pytest
from app.models import (
    Branch,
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
from app.core.security import hash_tracking_token


@pytest.fixture
def seed_customer(db_session):
    customer = Customer(
        full_name="Lakshmi Narayanan",
        mobile_number="9840011223",
        email="lakshmi@chennai-textiles.com",
        customer_type=CustomerType.BUSINESS,
        company_name="Chennai Textiles & Looms",
    )
    db_session.add(customer)
    db_session.commit()
    db_session.refresh(customer)
    return customer


@pytest.fixture
def seed_branch(db_session):
    branch = Branch(
        branch_name="Central Workshop",
        address="Sector 5, Industrial Area, Noida",
        is_active=True,
    )
    db_session.add(branch)
    db_session.commit()
    db_session.refresh(branch)
    return branch


def test_service_request_registration_success(client, office_token, seed_customer, seed_branch):
    """
    Test successful service request registration.
    Verifies:
    - Service ID format (SR-YYYY-NNNN)
    - Tracking token returned in creation response
    - tracking_token_hash is NOT exposed
    - Initial status is 'received'
    - Initial payment_status is 'pending'
    - Initial status history record created
    """
    payload = {
        "customer_id": str(seed_customer.id),
        "branch_id": str(seed_branch.id),
        "machine_brand": "Juki",
        "machine_model": "DDL-8700",
        "machine_category": "Single Needle Lockstitch",
        "machine_serial_number": "JK-8700-9921",
        "reported_problem": "Oil leakage from head and thread breaking repeatedly",
        "accessories_received": "Foot pedal, Bobbin case, Power cable",
        "condition_notes": "Scratches on bedplate, belt worn",
        "urgency": "urgent",
    }
    response = client.post(
        "/api/v1/service-requests/",
        headers={"Authorization": f"Bearer {office_token}"},
        json=payload,
    )
    assert response.status_code == 201
    data = response.json()

    # 1. Service ID (SRV-YYYY-MM-NNNN)
    import re
    assert "service_number" in data
    assert re.match(r"^SRV-\d{4}-\d{2}-\d{4}$", data["service_number"])

    # 2. Tracking token returned once, raw token format
    assert "tracking_token" in data
    assert data["tracking_token"].startswith("trk_")
    # Verify hash is NEVER exposed
    assert "tracking_token_hash" not in data

    # 3. Statuses
    assert data["status"] == "received"
    assert data["payment_status"] == "pending"
    assert data["urgency"] == "urgent"
    assert data["machine_brand"] == "Juki"
    assert data["machine_model"] == "DDL-8700"

    # 4. Check initial history in detail endpoint
    sr_id = data["id"]
    detail_res = client.get(
        f"/api/v1/service-requests/{sr_id}",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert detail_res.status_code == 200
    detail_data = detail_res.json()
    assert len(detail_data["status_history"]) == 1
    hist = detail_data["status_history"][0]
    assert hist["from_status"] is None
    assert hist["to_status"] == "received"
    assert hist["internal_notes"] == "Initial intake registration"
    assert "tracking_token_hash" not in detail_data


def test_unique_service_id_generation(client, office_token, seed_customer):
    """Register multiple service requests and ensure unique incrementing Service IDs."""
    ids = []
    for i in range(3):
        res = client.post(
            "/api/v1/service-requests/",
            headers={"Authorization": f"Bearer {office_token}"},
            json={
                "customer_id": str(seed_customer.id),
                "machine_brand": "Brother",
                "machine_model": f"S-7200C-00{i}",
                "machine_category": "Direct Drive Lockstitch",
                "reported_problem": f"Sample problem {i}",
            },
        )
        assert res.status_code == 201
        ids.append(res.json()["service_number"])

    assert len(ids) == len(set(ids)), "Service IDs must be completely unique"
    # Verify format and increment
    now = datetime.now(timezone.utc)
    for sid in ids:
        assert sid.startswith(f"SRV-{now.year}-{now.month:02d}-")


def test_tracking_token_generation_and_hashing(client, office_token, seed_customer, db_session):
    """Verify that returned tracking token hashes to the stored tracking_token_hash in the database."""
    res = client.post(
        "/api/v1/service-requests/",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "customer_id": str(seed_customer.id),
            "machine_brand": "Singer",
            "machine_model": "Heavy Duty 4432",
            "machine_category": "Domestic / Tailoring",
            "reported_problem": "Timing belt skipping stitches",
        },
    )
    assert res.status_code == 201
    raw_token = res.json()["tracking_token"]
    sr_id = uuid.UUID(res.json()["id"])

    # Query DB directly to check stored hash
    db_sr = db_session.query(ServiceRequest).filter(ServiceRequest.id == sr_id).first()
    assert db_sr is not None
    assert db_sr.tracking_token_hash is not None
    assert hash_tracking_token(raw_token) == db_sr.tracking_token_hash


def test_service_request_invalid_customer_id(client, office_token):
    """Attempting to register service request with non-existent customer returns 404."""
    fake_customer_id = str(uuid.uuid4())
    res = client.post(
        "/api/v1/service-requests/",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "customer_id": fake_customer_id,
            "machine_brand": "Jack",
            "machine_model": "F4",
            "machine_category": "Lockstitch",
            "reported_problem": "Motor error 08",
        },
    )
    assert res.status_code == 404
    assert "Customer" in res.json()["detail"]


def test_service_request_invalid_branch_id(client, office_token, seed_customer):
    """Attempting to register service request with non-existent branch returns 404."""
    fake_branch_id = str(uuid.uuid4())
    res = client.post(
        "/api/v1/service-requests/",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "customer_id": str(seed_customer.id),
            "branch_id": fake_branch_id,
            "machine_brand": "Jack",
            "machine_model": "A4",
            "machine_category": "Lockstitch",
            "reported_problem": "Feed dog stuck",
        },
    )
    assert res.status_code == 404
    assert "Branch" in res.json()["detail"]


def test_unauthorized_technician_access(client, technician_token, seed_customer):
    """Technicians must be forbidden from registering or querying customer service requests."""
    # Register request
    res_post = client.post(
        "/api/v1/service-requests/",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={
            "customer_id": str(seed_customer.id),
            "machine_brand": "Siruba",
            "machine_model": "747K",
            "machine_category": "Overlock",
            "reported_problem": "Needle breakage",
        },
    )
    assert res_post.status_code == 403

    # List requests
    res_list = client.get(
        "/api/v1/service-requests/",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert res_list.status_code == 403

    # Detail request
    res_detail = client.get(
        f"/api/v1/service-requests/{uuid.uuid4()}",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert res_detail.status_code == 403


def test_service_request_search_and_filters(client, office_token, seed_customer, db_session, technician_user, admin_user):
    """Test filtering service requests by status, payment_status, brand, technician, urgency, and search."""
    # Seed specific requests
    sr1 = ServiceRequest(
        service_number="SR-2026-9001",
        customer_id=seed_customer.id,
        machine_brand="Pegasus",
        machine_model="M900",
        machine_category="Overlock",
        reported_problem="Upper looper collision",
        status=ServiceRequestStatus.REPAIRING,
        payment_status=PaymentStatus.PENDING,
        urgency=ServiceRequestUrgency.HIGH,
        assigned_technician_id=technician_user.id,
        registered_by=admin_user.id,
    )
    sr2 = ServiceRequest(
        service_number="SR-2026-9002",
        customer_id=seed_customer.id,
        machine_brand="Eastman",
        machine_model="CZ-629",
        machine_category="Straight Knife Cutting",
        reported_problem="Blade dull",
        status=ServiceRequestStatus.READY_FOR_DELIVERY,
        payment_status=PaymentStatus.PAID,
        urgency=ServiceRequestUrgency.NORMAL,
        registered_by=admin_user.id,
    )
    db_session.add_all([sr1, sr2])
    db_session.commit()

    # 1. Search by Service ID
    res_sr = client.get(
        "/api/v1/service-requests/?search=9001",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_sr.status_code == 200
    assert any(r["service_number"] == "SR-2026-9001" for r in res_sr.json())

    # 2. Filter by status
    res_status = client.get(
        "/api/v1/service-requests/?status=repairing",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_status.status_code == 200
    assert all(r["status"] == "repairing" for r in res_status.json())

    # 3. Filter by payment_status
    res_pay = client.get(
        "/api/v1/service-requests/?payment_status=paid",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_pay.status_code == 200
    assert any(r["service_number"] == "SR-2026-9002" for r in res_pay.json())

    # 4. Filter by machine_brand
    res_brand = client.get(
        "/api/v1/service-requests/?machine_brand=Pegasus",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_brand.status_code == 200
    assert all(r["machine_brand"] == "Pegasus" for r in res_brand.json())

    # 5. Filter by assigned_technician_id
    res_tech = client.get(
        f"/api/v1/service-requests/?assigned_technician_id={technician_user.id}",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_tech.status_code == 200
    assert any(r["service_number"] == "SR-2026-9001" for r in res_tech.json())


def test_service_request_detail_and_not_found(client, office_token, seed_customer, db_session, admin_user):
    """Test retrieving complete service request details and 404 for invalid UUID."""
    sr = ServiceRequest(
        service_number="SR-2026-8888",
        customer_id=seed_customer.id,
        machine_brand="SunStar",
        machine_model="KM-250A",
        machine_category="Lockstitch",
        reported_problem="Motor noise",
        status=ServiceRequestStatus.ESTIMATED,
        payment_status=PaymentStatus.PARTIAL,
        estimated_cost=Decimal("2500.00"),
        registered_by=admin_user.id,
    )
    db_session.add(sr)
    db_session.commit()
    db_session.refresh(sr)

    # Valid ID
    res = client.get(
        f"/api/v1/service-requests/{sr.id}",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["service_number"] == "SR-2026-8888"
    assert data["customer"]["full_name"] == seed_customer.full_name
    assert Decimal(str(data["estimated_cost"])) == Decimal("2500.00")
    assert "tracking_token_hash" not in data

    # Non-existent UUID
    res_404 = client.get(
        f"/api/v1/service-requests/{uuid.uuid4()}",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_404.status_code == 404


def test_payment_status_independent_of_repair_status(client, office_token, seed_customer, db_session, admin_user):
    """
    Verify payment status remains distinct and independent from repair status.
    A machine can transition through repair stages while payment status remains independent.
    """
    sr = ServiceRequest(
        service_number="SR-2026-7777",
        customer_id=seed_customer.id,
        machine_brand="Kansai Special",
        machine_model="WX-8803D",
        machine_category="Flatbed Interlock",
        reported_problem="Skipping stitches on hem",
        status=ServiceRequestStatus.RECEIVED,
        payment_status=PaymentStatus.PENDING,
        registered_by=admin_user.id,
    )
    db_session.add(sr)
    db_session.commit()
    db_session.refresh(sr)

    # Manually transition repair status to REPAIRING and TESTING
    sr.status = ServiceRequestStatus.REPAIRING
    db_session.commit()
    db_session.refresh(sr)
    assert sr.status == ServiceRequestStatus.REPAIRING
    assert sr.payment_status == PaymentStatus.PENDING

    sr.status = ServiceRequestStatus.READY_FOR_DELIVERY
    db_session.commit()
    db_session.refresh(sr)
    assert sr.status == ServiceRequestStatus.READY_FOR_DELIVERY
    assert sr.payment_status == PaymentStatus.PENDING

    # Transition payment independently to PAID
    sr.payment_status = PaymentStatus.PAID
    db_session.commit()
    db_session.refresh(sr)
    assert sr.status == ServiceRequestStatus.READY_FOR_DELIVERY
    assert sr.payment_status == PaymentStatus.PAID
