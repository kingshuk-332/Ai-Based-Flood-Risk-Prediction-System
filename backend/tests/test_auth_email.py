import anyio
from fastapi.testclient import TestClient
from backend.main import app
from backend.services.email import send_password_reset_email
from backend.auth import create_access_token
from datetime import timedelta

client = TestClient(app)

def test_send_password_reset_email_simulated():
    # When SMTP is not configured, it should log and return True cleanly without raising
    result = anyio.run(
        send_password_reset_email,
        "disaster_officer@assam.gov.in",
        "officer1",
        "sample_jwt_reset_token_12345",
    )
    assert result is True


def test_forgot_password_and_reset_flow():
    with TestClient(app) as client:
        # Request forgot password for demo user or non-existent user
        res = client.post("/api/auth/forgot-password", json={"email": "nonexistent@example.com"})
        assert res.status_code == 200
        assert "message" in res.json()

        # Test reset password with valid token vs invalid token
        invalid_res = client.post("/api/auth/reset-password", json={"token": "invalid.token.here", "new_password": "NewSecretPass123!"})
        assert invalid_res.status_code == 401 or invalid_res.status_code == 400

        # Create valid reset token for user 'admin'
        valid_token = create_access_token(
            data={"sub": "admin", "purpose": "password_reset"},
            expires_delta=timedelta(minutes=15),
        )
        reset_res = client.post("/api/auth/reset-password", json={"token": valid_token, "new_password": "AdminNewSecret123!"})
        assert reset_res.status_code == 200
        assert "Password updated" in reset_res.json()["message"]

        # Restore admin password to 'admin123'
        restore_token = create_access_token(
            data={"sub": "admin", "purpose": "password_reset"},
            expires_delta=timedelta(minutes=15),
        )
        client.post("/api/auth/reset-password", json={"token": restore_token, "new_password": "admin123"})
