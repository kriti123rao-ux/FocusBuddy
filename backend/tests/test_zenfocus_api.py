"""ZenFocus backend API tests"""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://distraction-blocker-195.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

SEED_EMAIL = "alex@example.com"
SEED_PASSWORD = "focus123"


@pytest.fixture(scope="session")
def fresh_user():
    email = f"test_{uuid.uuid4().hex[:10]}@example.com"
    password = "TestPass123!"
    r = requests.post(f"{API}/auth/signup", json={"email": email, "password": password, "full_name": "Test User"})
    assert r.status_code == 201, r.text
    data = r.json()
    return {"email": email, "password": password, "token": data["access_token"], "user": data["user"]}


@pytest.fixture(scope="session")
def auth_headers(fresh_user):
    return {"Authorization": f"Bearer {fresh_user['token']}"}


# ---------- Auth ----------
class TestAuth:
    def test_signup_returns_token_and_user(self, fresh_user):
        assert fresh_user["token"]
        assert "id" in fresh_user["user"]
        assert fresh_user["user"]["email"] == fresh_user["email"]

    def test_duplicate_signup_400(self, fresh_user):
        r = requests.post(f"{API}/auth/signup", json={"email": fresh_user["email"], "password": "anything123"})
        assert r.status_code == 400

    def test_login_seeded_user(self):
        r = requests.post(f"{API}/auth/login", json={"email": SEED_EMAIL, "password": SEED_PASSWORD})
        assert r.status_code == 200, r.text
        assert r.json().get("access_token")

    def test_login_wrong_password_401(self):
        r = requests.post(f"{API}/auth/login", json={"email": SEED_EMAIL, "password": "wrongpw"})
        assert r.status_code == 401

    def test_me_requires_token(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_returns_user(self, auth_headers, fresh_user):
        r = requests.get(f"{API}/auth/me", headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["email"] == fresh_user["email"]


# ---------- Tasks CRUD ----------
class TestTasks:
    task_id = None

    def test_create(self, auth_headers):
        r = requests.post(f"{API}/tasks", json={"title": "TEST_task", "notes": "n"}, headers=auth_headers)
        assert r.status_code == 201, r.text
        data = r.json()
        assert data["title"] == "TEST_task"
        assert data["completed"] is False
        TestTasks.task_id = data["id"]

    def test_list_contains(self, auth_headers):
        r = requests.get(f"{API}/tasks", headers=auth_headers)
        assert r.status_code == 200
        assert any(t["id"] == TestTasks.task_id for t in r.json())

    def test_toggle_complete(self, auth_headers):
        r = requests.patch(f"{API}/tasks/{TestTasks.task_id}", json={"completed": True}, headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["completed"] is True
        assert r.json()["completed_at"] is not None

    def test_delete(self, auth_headers):
        r = requests.delete(f"{API}/tasks/{TestTasks.task_id}", headers=auth_headers)
        assert r.status_code == 200
        r2 = requests.patch(f"{API}/tasks/{TestTasks.task_id}", json={"completed": False}, headers=auth_headers)
        assert r2.status_code == 404


# ---------- Sessions & Stats ----------
class TestSessions:
    def test_create_session(self, auth_headers):
        r = requests.post(f"{API}/sessions", json={"duration_minutes": 25, "session_type": "focus"}, headers=auth_headers)
        assert r.status_code == 201
        assert r.json()["duration_minutes"] == 25

    def test_list_sessions(self, auth_headers):
        r = requests.get(f"{API}/sessions", headers=auth_headers)
        assert r.status_code == 200
        assert len(r.json()) >= 1

    def test_stats(self, auth_headers):
        r = requests.get(f"{API}/sessions/stats", headers=auth_headers)
        assert r.status_code == 200
        d = r.json()
        assert d["total_minutes"] >= 25
        assert d["total_sessions"] >= 1
        assert len(d["last_7_days"]) == 7


# ---------- Blocked apps ----------
class TestBlockedApps:
    custom_id = None

    def test_seven_defaults_seeded(self, auth_headers):
        r = requests.get(f"{API}/blocked-apps", headers=auth_headers)
        assert r.status_code == 200
        apps = r.json()
        names = {a["name"] for a in apps}
        expected = {"Instagram", "YouTube", "TikTok", "Facebook", "Twitter / X", "Snapchat", "Reddit"}
        assert expected.issubset(names), f"Missing: {expected - names}"
        assert len([a for a in apps if a["name"] in expected]) == 7

    def test_add_custom(self, auth_headers):
        r = requests.post(f"{API}/blocked-apps", json={"name": "TEST_CustomApp"}, headers=auth_headers)
        assert r.status_code == 201
        TestBlockedApps.custom_id = r.json()["id"]
        assert r.json()["icon_key"] == "custom"

    def test_toggle_blocked(self, auth_headers):
        r = requests.patch(f"{API}/blocked-apps/{TestBlockedApps.custom_id}", json={"blocked": False}, headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["blocked"] is False

    def test_delete_custom(self, auth_headers):
        r = requests.delete(f"{API}/blocked-apps/{TestBlockedApps.custom_id}", headers=auth_headers)
        assert r.status_code == 200


# ---------- Settings ----------
class TestSettings:
    def test_get_default_seeded(self, auth_headers):
        r = requests.get(f"{API}/settings", headers=auth_headers)
        assert r.status_code == 200
        s = r.json()
        assert s["focus_minutes"] == 25
        assert s["short_break_minutes"] == 5
        assert s["long_break_minutes"] == 15
        assert s["sessions_before_long_break"] == 4

    def test_update(self, auth_headers):
        r = requests.put(f"{API}/settings", json={"focus_minutes": 30, "deep_focus_mode": True}, headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["focus_minutes"] == 30
        assert r.json()["deep_focus_mode"] is True
        # verify persistence
        r2 = requests.get(f"{API}/settings", headers=auth_headers)
        assert r2.json()["focus_minutes"] == 30


# ---------- Auth required on protected routes ----------
class TestAuthRequired:
    @pytest.mark.parametrize("path", ["/tasks", "/sessions", "/sessions/stats", "/blocked-apps", "/settings"])
    def test_401_without_token(self, path):
        r = requests.get(f"{API}{path}")
        assert r.status_code == 401
