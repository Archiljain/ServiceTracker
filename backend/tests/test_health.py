from fastapi import status


def test_root_endpoint(client):
    """Test API root status and doc links."""
    response = client.get("/")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert "message" in data
    assert "docs" in data


def test_health_endpoint_healthy(client):
    """Test GET /api/health returns online status and verified database connectivity."""
    response = client.get("/api/health")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["status"] == "online"
    assert data["database"] == "healthy"
    assert "service" in data
