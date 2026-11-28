from fastapi import status
from app.models import User, UserRole


def test_login_success(client, office_user):
    """Test successful login with email and password."""
    response = client.post(
        "/api/auth/login",
        json={"email": "office@test.com", "password": "OfficePass123"}
    )
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"


def test_login_invalid_password(client, office_user):
    """Test login rejection when password is incorrect."""
    response = client.post(
        "/api/auth/login",
        json={"email": "office@test.com", "password": "WrongPassword!"}
    )
    assert response.status_code == status.HTTP_401_UNAUTHORIZED
    assert "detail" in response.json()


def test_login_nonexistent_user(client):
    """Test login rejection for unknown email."""
    response = client.post(
        "/api/auth/login",
        json={"email": "nonexistent@test.com", "password": "AnyPassword123"}
    )
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_login_inactive_user(client, inactive_user):
    """Test login rejection for deactivated user."""
    response = client.post(
        "/api/auth/login",
        json={"email": "inactive@test.com", "password": "InactivePass123"}
    )
    assert response.status_code == status.HTTP_403_FORBIDDEN
    assert "inactive" in response.json()["detail"].lower()


def test_me_endpoint_authenticated(client, office_user, office_token):
    """Test GET /api/auth/me with valid Bearer token."""
    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {office_token}"}
    )
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["email"] == "office@test.com"
    assert data["full_name"] == "Office Staff"
    assert data["role"] == "office"
    # Ensure password hash is NEVER exposed
    assert "password_hash" not in data
    assert "password" not in data


def test_me_endpoint_unauthenticated(client):
    """Test GET /api/auth/me rejected without token."""
    response = client.get("/api/auth/me")
    assert response.status_code == status.HTTP_401_UNAUTHORIZED
