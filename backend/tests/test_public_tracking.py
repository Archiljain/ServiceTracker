from datetime import datetime, timezone
from decimal import Decimal
import pytest

from app.core.security import generate_tracking_token, hash_tracking_token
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
def tracking_customer(db_session):
    customer = Customer(
        full_name="Pooja Sharma",
        mobile_number="+91 98765 43210",
        customer_type=CustomerType.INDIVIDUAL,
    )
    db_session.add(customer)
    db_session.commit()
    db_session.refresh(customer)
    return customer


@pytest.fixture
def public_service_request(db_session, tracking_customer, admin_user, technician_user):
    raw_token, token_hash = generate_tracking_token()

    sr = ServiceRequest(
        service_number="SR-2026-3001",
        customer_id=tracking_customer.id,
        machine_brand="Juki",
        machine_model="HZL-DX7",
        machine_category="Computerized Sewing",
        machine_serial_number="JK-DX7-5544",
        reported_problem="Automatic thread trimmer jammed",
        accessories_received="Standard presser foot, Power cord",
        condition_notes="Minor scratches on bed",
        status=ServiceRequestStatus.REPAIRING,
        payment_status=PaymentStatus.PENDING,
        urgency=ServiceRequestUrgency.NORMAL,
        tracking_token_hash=token_hash,
        assigned_technician_id=technician_user.id,
        registered_by=admin_user.id,
        technician_notes="Internal confidential technician note: Cutter cam solenoid defective.",
        customer_progress_update="Our workshop is replacing the thread trimming assembly.",
        estimated_cost=Decimal("3500.00"),
        final_charges=Decimal("3200.00"),
    )
    db_session.add(sr)
    db_session.flush()

    # Initial history entry (received with default/blank notes)
    h1 = ServiceStatusHistory(
        service_request_id=sr.id,
        from_status=None,
        to_status=ServiceRequestStatus.RECEIVED,
        changed_by_user_id=admin_user.id,
        internal_notes="Internal intake registration note",
        customer_visible_notes=None,  # Should fallback to safe default
        created_at=datetime(2026, 11, 28, 10, 0, 0, tzinfo=timezone.utc),
    )

    # Diagnosis history entry (diagnosing with customer-visible note)
    h2 = ServiceStatusHistory(
        service_request_id=sr.id,
        from_status=ServiceRequestStatus.RECEIVED,
        to_status=ServiceRequestStatus.DIAGNOSING,
        changed_by_user_id=technician_user.id,
        internal_notes="Internal diagnosis note: Checked gear play",
        customer_visible_notes="Initial diagnostic complete by our senior technician.",
        created_at=datetime(2026, 11, 28, 14, 30, 0, tzinfo=timezone.utc),
    )

    # Repairing history entry
    h3 = ServiceStatusHistory(
        service_request_id=sr.id,
        from_status=ServiceRequestStatus.DIAGNOSING,
        to_status=ServiceRequestStatus.REPAIRING,
        changed_by_user_id=technician_user.id,
        internal_notes="Internal repair note: Installing solenoid",
        customer_visible_notes="Replacing thread trimmer assembly.",
        created_at=datetime(2026, 11, 29, 9, 15, 0, tzinfo=timezone.utc),
    )

    db_session.add_all([h1, h2, h3])
    db_session.commit()
    db_session.refresh(sr)

    return sr, raw_token


# ---------------------------------------------------------------------------
# 1. Valid tracking token returns the correct public service details
# ---------------------------------------------------------------------------
def test_valid_tracking_token_returns_correct_details(client, public_service_request):
    sr, raw_token = public_service_request
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    data = response.json()

    assert data["service_number"] == "SR-2026-3001"
    assert data["machine_brand"] == "Juki"
    assert data["machine_model"] == "HZL-DX7"
    assert data["machine_category"] == "Computerized Sewing"
    assert data["machine_serial_number"] == "JK-DX7-5544"
    assert data["status"] == "repairing"
    assert data["customer_name"] == "Pooja Sharma"


# ---------------------------------------------------------------------------
# 2. Invalid token returns 404
# ---------------------------------------------------------------------------
def test_invalid_token_returns_404(client):
    # Short / malformed token
    response = client.get("/api/v1/public/track/inv")
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


# ---------------------------------------------------------------------------
# 3. Unknown token returns 404
# ---------------------------------------------------------------------------
def test_unknown_token_returns_404(client):
    response = client.get("/api/v1/public/track/trk_unknown_valid_format_token_12345")
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


# ---------------------------------------------------------------------------
# 4. Tracking endpoint works without authentication (no auth header)
# ---------------------------------------------------------------------------
def test_tracking_works_without_authentication(client, public_service_request):
    _, raw_token = public_service_request
    # Calling client.get with NO Authorization header
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200


# ---------------------------------------------------------------------------
# 5. Public response does not contain tracking_token_hash
# ---------------------------------------------------------------------------
def test_public_response_does_not_contain_token_hash(client, public_service_request):
    sr, raw_token = public_service_request
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    text_data = response.text
    assert "tracking_token_hash" not in text_data
    assert sr.tracking_token_hash not in text_data


# ---------------------------------------------------------------------------
# 6. Public response does not contain internal technician notes
# ---------------------------------------------------------------------------
def test_public_response_does_not_contain_internal_technician_notes(client, public_service_request):
    _, raw_token = public_service_request
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    assert "Cutter cam solenoid defective" not in response.text
    assert "technician_notes" not in response.json()


# ---------------------------------------------------------------------------
# 7. Public response does not contain internal history notes
# ---------------------------------------------------------------------------
def test_public_response_does_not_contain_internal_history_notes(client, public_service_request):
    _, raw_token = public_service_request
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    assert "Internal intake registration note" not in response.text
    assert "Internal diagnosis note" not in response.text
    assert "internal_notes" not in response.text


# ---------------------------------------------------------------------------
# 8. Public response does not contain estimates or final charges
# ---------------------------------------------------------------------------
def test_public_response_does_not_contain_financial_figures(client, public_service_request):
    _, raw_token = public_service_request
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    data = response.json()
    assert "estimated_cost" not in data
    assert "final_charges" not in data
    assert "3500" not in response.text
    assert "3200" not in response.text


# ---------------------------------------------------------------------------
# 9. Public response does not contain payment status
# ---------------------------------------------------------------------------
def test_public_response_does_not_contain_payment_status(client, public_service_request):
    _, raw_token = public_service_request
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    assert "payment_status" not in response.json()


# ---------------------------------------------------------------------------
# 10. Public response does not expose assigned technician details
# ---------------------------------------------------------------------------
def test_public_response_does_not_expose_assigned_technician(client, public_service_request, technician_user):
    _, raw_token = public_service_request
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    assert "assigned_technician_id" not in response.json()
    assert str(technician_user.id) not in response.text
    assert technician_user.email not in response.text


# ---------------------------------------------------------------------------
# 11. Customer phone number is masked
# ---------------------------------------------------------------------------
def test_customer_phone_number_is_masked(client, public_service_request):
    _, raw_token = public_service_request
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    data = response.json()
    masked = data["masked_mobile_number"]
    assert masked is not None
    assert "*" in masked
    # Full unmasked phone must never appear
    assert "+91 98765 43210" not in response.text
    # Ends with last 4 digits
    assert masked.endswith("3210")


# ---------------------------------------------------------------------------
# 12. Status history is chronological
# ---------------------------------------------------------------------------
def test_status_history_is_chronological(client, public_service_request):
    _, raw_token = public_service_request
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    timeline = response.json()["timeline"]
    assert len(timeline) == 3

    statuses = [entry["status"] for entry in timeline]
    assert statuses == ["received", "diagnosing", "repairing"]

    # Verify chronological ascending timestamps
    timestamps = [entry["timestamp"] for entry in timeline]
    assert timestamps == sorted(timestamps)


# ---------------------------------------------------------------------------
# 13. Customer-visible notes are displayed
# ---------------------------------------------------------------------------
def test_customer_visible_notes_are_displayed(client, public_service_request):
    _, raw_token = public_service_request
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    timeline = response.json()["timeline"]
    messages = [entry["message"] for entry in timeline]
    assert "Initial diagnostic complete by our senior technician." in messages
    assert "Replacing thread trimmer assembly." in messages


# ---------------------------------------------------------------------------
# 14. Safe default messages are used when no public note exists
# ---------------------------------------------------------------------------
def test_safe_default_messages_when_no_note(client, public_service_request):
    _, raw_token = public_service_request
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    timeline = response.json()["timeline"]
    # The first entry had customer_visible_notes=None
    first_entry = timeline[0]
    assert first_entry["status"] == "received"
    assert first_entry["message"] == "Machine received at our service centre."

    # Test Hindi language default message (?lang=hi)
    res_hi = client.get(f"/api/v1/public/track/{raw_token}?lang=hi")
    assert res_hi.status_code == 200
    timeline_hi = res_hi.json()["timeline"]
    assert timeline_hi[0]["message"] == "मशीन हमारे सर्विस सेंटर पर प्राप्त हुई।"


# ---------------------------------------------------------------------------
# 15. Service ID alone cannot retrieve a record
# ---------------------------------------------------------------------------
def test_service_id_alone_cannot_retrieve_record(client, public_service_request):
    sr, _ = public_service_request
    # Passing the service_number instead of tracking_token must return 404
    response = client.get(f"/api/v1/public/track/{sr.service_number}")
    assert response.status_code == 404


# ---------------------------------------------------------------------------
# 16. Different tokens cannot access another service request
# ---------------------------------------------------------------------------
def test_different_tokens_cannot_access_another_record(client, db_session, tracking_customer, admin_user):
    token1, hash1 = generate_tracking_token()
    token2, hash2 = generate_tracking_token()

    sr1 = ServiceRequest(
        service_number="SR-2026-4001",
        customer_id=tracking_customer.id,
        machine_brand="Singer",
        machine_model="Heavy Duty",
        machine_category="Tailoring",
        reported_problem="Motor humming",
        tracking_token_hash=hash1,
        registered_by=admin_user.id,
    )
    sr2 = ServiceRequest(
        service_number="SR-2026-4002",
        customer_id=tracking_customer.id,
        machine_brand="Pegasus",
        machine_model="M952",
        machine_category="Overlock",
        reported_problem="Looper thread snaps",
        tracking_token_hash=hash2,
        registered_by=admin_user.id,
    )
    db_session.add_all([sr1, sr2])
    db_session.commit()

    res1 = client.get(f"/api/v1/public/track/{token1}")
    assert res1.status_code == 200
    assert res1.json()["service_number"] == "SR-2026-4001"
    assert res1.json()["machine_brand"] == "Singer"

    res2 = client.get(f"/api/v1/public/track/{token2}")
    assert res2.status_code == 200
    assert res2.json()["service_number"] == "SR-2026-4002"
    assert res2.json()["machine_brand"] == "Pegasus"


# ---------------------------------------------------------------------------
# 17. Invalid and unknown tokens produce consistent public responses
# ---------------------------------------------------------------------------
def test_invalid_and_unknown_tokens_produce_consistent_404(client):
    res_malformed = client.get("/api/v1/public/track/short")
    res_unknown = client.get("/api/v1/public/track/trk_unknown_high_entropy_random_string_999")

    assert res_malformed.status_code == 404
    assert res_unknown.status_code == 404
    # Identical generic error message to prevent enumeration
    assert res_malformed.json()["detail"] == res_unknown.json()["detail"]


# ---------------------------------------------------------------------------
# 18. No authentication token is required
# ---------------------------------------------------------------------------
def test_no_authentication_token_required(client, public_service_request):
    _, raw_token = public_service_request
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    assert "service_number" in response.json()
