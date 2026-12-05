import uuid
import pytest
from app.models import Customer, CustomerType


def test_customer_creation_individual(client, office_token):
    """Test creating an individual customer with valid phone and optional email."""
    response = client.post(
        "/api/v1/customers/",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "full_name": "Arun Sharma",
            "mobile_number": "+91 98765 43210",
            "email": "arun@example.com",
            "customer_type": "individual",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["full_name"] == "Arun Sharma"
    assert data["mobile_number"] == "+91 98765 43210"
    assert data["email"] == "arun@example.com"
    assert data["customer_type"] == "individual"
    assert data["company_name"] is None
    assert "id" in data
    assert "created_at" in data


def test_customer_creation_business(client, office_token):
    """Test creating a business customer with company name."""
    response = client.post(
        "/api/v1/customers/",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "full_name": "Meera Patel",
            "mobile_number": "9820011223",
            "email": "meera@patelgarments.in",
            "customer_type": "business",
            "company_name": "Patel Garments Pvt Ltd",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["full_name"] == "Meera Patel"
    assert data["customer_type"] == "business"
    assert data["company_name"] == "Patel Garments Pvt Ltd"


def test_customer_validation_missing_name_or_invalid_phone(client, office_token):
    """Test that empty names or invalid phone numbers are rejected with 422."""
    # Blank name
    res1 = client.post(
        "/api/v1/customers/",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "full_name": "   ",
            "mobile_number": "9876543210",
        },
    )
    assert res1.status_code == 422

    # Phone too short (< 10 digits)
    res2 = client.post(
        "/api/v1/customers/",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "full_name": "Short Phone",
            "mobile_number": "12345",
        },
    )
    assert res2.status_code == 422


def test_customer_validation_business_missing_company(client, office_token):
    """Test that business customers without company name are rejected."""
    response = client.post(
        "/api/v1/customers/",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "full_name": "Vikram Seth",
            "mobile_number": "9876543210",
            "customer_type": "business",
            "company_name": "   ",
        },
    )
    assert response.status_code == 422


def test_customer_duplicate_prevention(client, office_token):
    """Test that accidental duplicate registration (same phone and same name) is prevented with 409."""
    payload = {
        "full_name": "Suresh Raina",
        "mobile_number": "9811122233",
        "customer_type": "individual",
    }
    res1 = client.post(
        "/api/v1/customers/",
        headers={"Authorization": f"Bearer {office_token}"},
        json=payload,
    )
    assert res1.status_code == 201

    # Exact duplicate submission
    res2 = client.post(
        "/api/v1/customers/",
        headers={"Authorization": f"Bearer {office_token}"},
        json=payload,
    )
    assert res2.status_code == 409
    assert "already registered" in res2.json()["detail"]


def test_customer_search_and_filters(client, office_token, db_session):
    """Test searching customers across name, mobile, and company, plus pagination."""
    # Seed customers
    c1 = Customer(
        full_name="Deepak Chopra",
        mobile_number="9871110001",
        email="deepak@chopra.in",
        company_name="Chopra Exports",
        customer_type=CustomerType.BUSINESS,
    )
    c2 = Customer(
        full_name="Ananya Panday",
        mobile_number="9872220002",
        email="ananya@panday.in",
        customer_type=CustomerType.INDIVIDUAL,
    )
    c3 = Customer(
        full_name="Rohit Sharma",
        mobile_number="9873330003",
        customer_type=CustomerType.INDIVIDUAL,
    )
    db_session.add_all([c1, c2, c3])
    db_session.commit()

    # General search by name
    res_name = client.get(
        "/api/v1/customers/?search=Chopra",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_name.status_code == 200
    results = res_name.json()
    assert len(results) >= 1
    assert any(c["full_name"] == "Deepak Chopra" for c in results)

    # Search by mobile
    res_phone = client.get(
        "/api/v1/customers/?search=9872220002",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_phone.status_code == 200
    assert len(res_phone.json()) == 1
    assert res_phone.json()[0]["full_name"] == "Ananya Panday"

    # Filter by customer_type
    res_type = client.get(
        "/api/v1/customers/?customer_type=business",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_type.status_code == 200
    assert all(c["customer_type"] == "business" for c in res_type.json())

    # Pagination
    res_page = client.get(
        "/api/v1/customers/?limit=2&offset=0",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_page.status_code == 200
    assert len(res_page.json()) <= 2


def test_customer_detail_and_not_found(client, office_token, db_session):
    """Test retrieving customer by ID, and 404 for non-existent ID."""
    cust = Customer(
        full_name="Kavita Krishnan",
        mobile_number="9899988877",
        customer_type=CustomerType.INDIVIDUAL,
    )
    db_session.add(cust)
    db_session.commit()
    db_session.refresh(cust)

    # Valid ID
    res = client.get(
        f"/api/v1/customers/{cust.id}",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res.status_code == 200
    assert res.json()["full_name"] == "Kavita Krishnan"

    # Non-existent UUID
    fake_id = uuid.uuid4()
    res_404 = client.get(
        f"/api/v1/customers/{fake_id}",
        headers={"Authorization": f"Bearer {office_token}"},
    )
    assert res_404.status_code == 404


def test_customer_patch_update(client, office_token, db_session):
    """Test updating customer contact info and preventing system field overrides."""
    cust = Customer(
        full_name="Old Name",
        mobile_number="9800011122",
        customer_type=CustomerType.INDIVIDUAL,
    )
    db_session.add(cust)
    db_session.commit()
    db_session.refresh(cust)
    original_created_at = cust.created_at

    fake_new_id = uuid.uuid4()
    res = client.patch(
        f"/api/v1/customers/{cust.id}",
        headers={"Authorization": f"Bearer {office_token}"},
        json={
            "full_name": "New Name",
            "email": "newname@domain.com",
            "id": str(fake_new_id),  # Attempted override of primary key
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["full_name"] == "New Name"
    assert data["email"] == "newname@domain.com"
    # ID must remain the original ID
    assert data["id"] == str(cust.id)

    db_session.refresh(cust)
    assert cust.full_name == "New Name"
    assert cust.created_at == original_created_at


def test_customer_unauthorized_technician_access(client, technician_token):
    """Technicians must be forbidden from accessing customer management endpoints."""
    # List
    res_list = client.get(
        "/api/v1/customers/",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert res_list.status_code == 403

    # Create
    res_create = client.post(
        "/api/v1/customers/",
        headers={"Authorization": f"Bearer {technician_token}"},
        json={"full_name": "Forbidden", "mobile_number": "9876543210"},
    )
    assert res_create.status_code == 403

    # Detail
    res_get = client.get(
        f"/api/v1/customers/{uuid.uuid4()}",
        headers={"Authorization": f"Bearer {technician_token}"},
    )
    assert res_get.status_code == 403
