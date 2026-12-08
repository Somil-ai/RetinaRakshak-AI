import uuid
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_check():
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "healthy"
    assert "RetinaRakshak" in data["service"]


def test_auth_flow_and_rbac_guard():
    email = f"doc_{uuid.uuid4().hex[:8]}@retinarakshak.ai"
    password = "TestPassword123"

    # 1. Register a doctor account
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Test Doctor",
            "email": email,
            "password": password,
            "role": "doctor",
        },
    )
    assert reg.status_code == 201
    assert reg.json()["email"] == email

    # 2. Login and get JWT token
    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 3. Verify /me returns the logged-in user
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["role"] == "doctor"

    # 4. Verify RBAC blocks a doctor from accessing Admin endpoints
    admin_res = client.get("/api/admin/users", headers=headers)
    assert admin_res.status_code == 403