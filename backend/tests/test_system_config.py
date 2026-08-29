from fastapi.testclient import TestClient
from backend.main import app
from backend.auth import create_access_token
from backend.models.user import User


def test_system_config_persistence_with_admin():
    with TestClient(app) as client:
        # Generate admin token
        admin_token = create_access_token({"sub": "admin", "role": "admin"})
        headers = {"Authorization": f"Bearer {admin_token}"}

        # Initial get
        get_res = client.get("/api/admin/config", headers=headers)
        assert get_res.status_code == 200
        initial_val = get_res.json()["alert_threshold"]
        assert isinstance(initial_val, int)

        # Update threshold to 78
        update_res = client.put("/api/admin/config", json={"alert_threshold": 78}, headers=headers)
        assert update_res.status_code == 200
        updated_data = update_res.json()
        assert updated_data["alert_threshold"] == 78
        assert updated_data["updated_by"] == "admin"
        assert updated_data["updated_at"] is not None

        # Fetch again to verify DB persistence
        get_res2 = client.get("/api/admin/config", headers=headers)
        assert get_res2.status_code == 200
        assert get_res2.json()["alert_threshold"] == 78

        # Reset back to default
        client.put("/api/admin/config", json={"alert_threshold": 65}, headers=headers)

