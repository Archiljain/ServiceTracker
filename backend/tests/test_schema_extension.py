import uuid
from datetime import datetime, timezone, date
from decimal import Decimal
import pytest
from sqlalchemy.exc import IntegrityError

from app.models import (
    User,
    UserRole,
    Customer,
    CustomerType,
    ServiceRequest,
    ServiceRequestStatus,
    ServiceRequestUrgency,
    PaymentStatus,
    ServiceStatusHistory,
    ServiceIdSequence,
)
from app.core.security import generate_tracking_token, hash_tracking_token
from app.core.service_number import generate_service_number


def test_customer_extension(db_session):
    """Test customer extension fields (company_name and customer_type)."""
    # 1. Customer with business type and company
    cust_biz = Customer(
        full_name="Rajesh Verma",
        mobile_number="+91 98201 44521",
        email="rajesh@apex.in",
        company_name="Apex Precision Engineering",
        customer_type=CustomerType.BUSINESS,
    )
    db_session.add(cust_biz)

    # 2. Customer with individual type and omitted company (defaults to individual)
    cust_ind = Customer(
        full_name="Pooja Hegde",
        mobile_number="+91 97401 22890",
    )
    db_session.add(cust_ind)
    db_session.commit()

    db_session.refresh(cust_biz)
    db_session.refresh(cust_ind)

    assert cust_biz.company_name == "Apex Precision Engineering"
    assert cust_biz.customer_type == CustomerType.BUSINESS
    assert cust_ind.company_name is None
    assert cust_ind.customer_type == CustomerType.INDIVIDUAL


def test_service_request_extension_and_relationships(db_session):
    """Test all new Sprint 2 ServiceRequest fields and independent User relationships."""
    # Create Users with distinct roles
    office_user = User(
        full_name="Sita Ram (Office)",
        email="sita@servicetrack.internal",
        password_hash="hash1",
        role=UserRole.OFFICE,
    )
    tech_user = User(
        full_name="Vikram Sharma (Tech)",
        email="vikram@servicetrack.internal",
        password_hash="hash2",
        role=UserRole.TECHNICIAN,
    )
    verifier_user = User(
        full_name="Admin Boss (Verifier)",
        email="boss@servicetrack.internal",
        password_hash="hash3",
        role=UserRole.ADMIN,
    )
    db_session.add_all([office_user, tech_user, verifier_user])

    customer = Customer(
        full_name="Anand Kulkarni",
        mobile_number="+91 94220 88712",
        company_name="Kirloskar Ferrous",
        customer_type=CustomerType.BUSINESS,
    )
    db_session.add(customer)
    db_session.commit()

    # Generate secure token hash
    raw_token, token_hash = generate_tracking_token()

    # Create ServiceRequest with all Sprint 2 fields
    now = datetime.now(timezone.utc)
    target_date = date(2026, 12, 5)
    parts_data = [
        {"item": "OEM Seal Kit", "qty": 1, "part_no": "SK-441"},
        {"item": "Deep Groove Ball Bearing #6208", "qty": 2, "part_no": "BRG-6208"},
    ]

    req = ServiceRequest(
        service_number="SR-2026-0001",
        customer_id=customer.id,
        registered_by=office_user.id,
        assigned_technician_id=tech_user.id,
        machine_brand="Atlas Copco",
        machine_model="GA 37 VSD+",
        machine_category="Rotary Screw Compressor",
        machine_serial_number="AC-9981",
        reported_problem="High operating temperature and pressure drop.",
        accessories_received="Power cord, sensor probe",
        condition_notes="Minor scratches on cowl",
        status=ServiceRequestStatus.REPAIRING,
        payment_status=PaymentStatus.PARTIAL,
        urgency=ServiceRequestUrgency.HIGH,
        tracking_token_hash=token_hash,
        customer_progress_update="New bearings and seal kit installed. Calibration in progress.",
        approved_completion_date=target_date,
        technician_notes="Insulation test > 100MΩ. Vibration level normalized.",
        required_parts=parts_data,
        estimated_cost=Decimal("24500.50"),
        final_charges=Decimal("24500.50"),
        verified_by_user_id=verifier_user.id,
        verified_at=now,
    )
    db_session.add(req)
    db_session.commit()
    db_session.refresh(req)

    # 1. Verify numeric decimal precision
    assert req.estimated_cost == Decimal("24500.50")
    assert req.final_charges == Decimal("24500.50")

    # 2. Verify structured JSON storage
    assert req.required_parts == parts_data
    assert len(req.required_parts) == 2
    assert req.required_parts[0]["part_no"] == "SK-441"

    # 3. Verify date and urgency
    assert req.urgency == ServiceRequestUrgency.HIGH
    assert req.approved_completion_date == target_date
    assert req.tracking_token_hash == token_hash

    # 4. Verify independent User relationships
    assert req.registered_by_user.id == office_user.id
    assert req.assigned_technician.id == tech_user.id
    assert req.verified_by_user.id == verifier_user.id
    assert req.customer.id == customer.id

    # 5. Verify back-populates on User models
    assert req in office_user.service_requests_registered
    assert req in tech_user.service_requests_assigned
    assert req in verifier_user.service_requests_verified


def test_tracking_token_hash_unique_constraint(db_session):
    """Test that tracking_token_hash enforces uniqueness."""
    cust = Customer(full_name="Test Cust", mobile_number="1234567890")
    user = User(full_name="User", email="u@test.com", password_hash="h", role=UserRole.OFFICE)
    db_session.add_all([cust, user])
    db_session.commit()

    _, token_hash = generate_tracking_token()

    req1 = ServiceRequest(
        service_number="SR-2026-0010",
        customer_id=cust.id,
        registered_by=user.id,
        machine_brand="Juki",
        machine_model="DDL-8700",
        machine_category="Sewing",
        reported_problem="Motor issue",
        tracking_token_hash=token_hash,
    )
    db_session.add(req1)
    db_session.commit()

    # Attempt second request with identical token hash
    req2 = ServiceRequest(
        service_number="SR-2026-0011",
        customer_id=cust.id,
        registered_by=user.id,
        machine_brand="Brother",
        machine_model="S-7200",
        machine_category="Sewing",
        reported_problem="Needle stuck",
        tracking_token_hash=token_hash,
    )
    db_session.add(req2)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_service_status_history_lifecycle(db_session):
    """Test service status history logging and relationship to ServiceRequest and User."""
    cust = Customer(full_name="Test Customer", mobile_number="9876543210")
    user_intake = User(full_name="Intake Agent", email="intake@test.com", password_hash="h", role=UserRole.OFFICE)
    user_tech = User(full_name="Technician 1", email="tech@test.com", password_hash="h", role=UserRole.TECHNICIAN)
    user_supervisor = User(full_name="Supervisor", email="super@test.com", password_hash="h", role=UserRole.ADMIN)
    db_session.add_all([cust, user_intake, user_tech, user_supervisor])
    db_session.commit()

    req = ServiceRequest(
        service_number="SR-2026-0020",
        customer_id=cust.id,
        registered_by=user_intake.id,
        machine_brand="Pegasus",
        machine_model="M952",
        machine_category="Overlock",
        reported_problem="Looper timing off",
        status=ServiceRequestStatus.RECEIVED,
    )
    db_session.add(req)
    db_session.commit()

    # Step 1: Intake history event
    h1 = ServiceStatusHistory(
        service_request_id=req.id,
        from_status=None,
        to_status=ServiceRequestStatus.RECEIVED,
        changed_by_user_id=user_intake.id,
        internal_notes="Machine logged in at reception.",
        customer_visible_notes="Machine received at workshop.",
    )

    # Step 2: Diagnosis started by technician
    h2 = ServiceStatusHistory(
        service_request_id=req.id,
        from_status=ServiceRequestStatus.RECEIVED,
        to_status=ServiceRequestStatus.DIAGNOSING,
        changed_by_user_id=user_tech.id,
        internal_notes="Hook timing displaced by 1.2mm.",
        customer_visible_notes="Technician is inspecting machine.",
    )

    # Step 3: Verified ready for collection by supervisor
    h3 = ServiceStatusHistory(
        service_request_id=req.id,
        from_status=ServiceRequestStatus.TESTING,
        to_status=ServiceRequestStatus.READY_FOR_DELIVERY,
        changed_by_user_id=user_supervisor.id,
        internal_notes="Quality checklist verified. Cleaned and staged.",
        customer_visible_notes="Machine is ready for collection at Bay 4.",
    )

    db_session.add_all([h1, h2, h3])
    db_session.commit()
    db_session.refresh(req)

    # Verify history is ordered and linked
    assert len(req.status_history) == 3
    assert req.status_history[0].to_status == ServiceRequestStatus.RECEIVED
    assert req.status_history[1].to_status == ServiceRequestStatus.DIAGNOSING
    assert req.status_history[2].to_status == ServiceRequestStatus.READY_FOR_DELIVERY

    # Verify changed_by_user relationship
    assert req.status_history[0].changed_by_user.id == user_intake.id
    assert req.status_history[1].changed_by_user.id == user_tech.id
    assert req.status_history[2].changed_by_user.id == user_supervisor.id

    # Verify cascade deletion
    req_id = req.id
    db_session.delete(req)
    db_session.commit()

    remaining_history = db_session.query(ServiceStatusHistory).filter(
        ServiceStatusHistory.service_request_id == req_id
    ).all()
    assert len(remaining_history) == 0


def test_concurrency_safe_service_number_generator(db_session):
    """Test Service ID generation format SR-YYYY-NNNN and collision avoidance."""
    user = User(full_name="User", email="gen@test.com", password_hash="h", role=UserRole.OFFICE)
    cust = Customer(full_name="Cust", mobile_number="12345")
    db_session.add_all([user, cust])
    db_session.commit()

    # 1. Fresh generation for a test year
    num1 = generate_service_number(db_session, year=2028)
    assert num1 == "SR-2028-0001"

    num2 = generate_service_number(db_session, year=2028)
    assert num2 == "SR-2028-0002"

    num3 = generate_service_number(db_session, year=2028)
    assert num3 == "SR-2028-0003"

    # 2. Existing seeded record collision prevention
    # If SR-2029-0891 is already registered, generator must pick up at 0892
    existing_sr = ServiceRequest(
        service_number="SR-2029-0891",
        customer_id=cust.id,
        registered_by=user.id,
        machine_brand="Makino",
        machine_model="VMC",
        machine_category="Spindle",
        reported_problem="Vibration",
    )
    db_session.add(existing_sr)
    db_session.commit()

    next_num = generate_service_number(db_session, year=2029)
    assert next_num == "SR-2029-0892"

    next_num_2 = generate_service_number(db_session, year=2029)
    assert next_num_2 == "SR-2029-0893"


def test_token_generation_and_hashing():
    """Test cryptographic token generation and SHA-256 hashing."""
    raw_token, token_hash = generate_tracking_token()

    assert raw_token.startswith("trk_")
    assert len(raw_token) >= 28
    assert len(token_hash) == 64  # SHA-256 hex string

    # Verify hashing deterministic check
    recomputed = hash_tracking_token(raw_token)
    assert recomputed == token_hash

    # Verify different tokens produce distinct hashes
    raw_token_2, token_hash_2 = generate_tracking_token()
    assert raw_token != raw_token_2
    assert token_hash != token_hash_2
