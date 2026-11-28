from fastapi import status


def test_admin_can_list_users(client, admin_token, office_user):
    """Test that admin users can list all staff members."""
    response = client.get(
        "/api/users/",
        headers={"Authorization": f"Bearer {admin_token}"}
    )
    assert response.status_code == status.HTTP_200_OK
    users = response.json()
    assert len(users) >= 2


def test_office_cannot_list_users(client, office_token):
    """Test RBAC: office role cannot access admin user list."""
    response = client.get(
        "/api/users/",
        headers={"Authorization": f"Bearer {office_token}"}
    )
    assert response.status_code == status.HTTP_403_FORBIDDEN


def test_admin_can_create_user(client, admin_token):
    """Test admin creating a technician user account."""
    new_user_data = {
        "email": "tech.john@test.com",
        "full_name": "John Technician",
        "phone": "+19876543210",
        "password": "TechPassword123",
        "role": "technician",
        "is_active": True
    }
    response = client.post(
        "/api/users/",
        json=new_user_data,
        headers={"Authorization": f"Bearer {admin_token}"}
    )
    assert response.status_code == status.HTTP_201_CREATED
    data = response.json()
    assert data["email"] == "tech.john@test.com"
    assert data["role"] == "technician"
    assert "id" in data
    assert "password_hash" not in data


def test_office_cannot_create_user(client, office_token):
    """Test RBAC: office role cannot create user accounts."""
    new_user_data = {
        "email": "hacker@test.com",
        "full_name": "Hacker",
        "password": "Password123",
        "role": "admin"
    }
    response = client.post(
        "/api/users/",
        json=new_user_data,
        headers={"Authorization": f"Bearer {office_token}"}
    )
    assert response.status_code == status.HTTP_403_FORBIDDEN
