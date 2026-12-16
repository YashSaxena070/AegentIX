from tests.conftest import create_agent, signup


def test_signup_login_and_me(client):
    signup(client)
    response = client.post("/api/auth/login", json={"email": "ADA@example.com", "password": "correct-horse"})
    assert response.status_code == 200
    token = response.json()["token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.json()["email"] == "ada@example.com"


def test_wrong_password_and_duplicate_email(client):
    signup(client)
    assert client.post("/api/auth/login", json={"email": "ada@example.com", "password": "nope-nope"}).status_code == 401
    response = client.post("/api/auth/signup", json={"name": "A", "email": "ada@example.com", "password": "12345678"})
    assert response.status_code == 409


def test_requests_without_login_are_rejected(client):
    assert client.get("/api/agents").status_code == 401
    assert client.get("/api/agents", headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_api_key_works_like_a_login(client, auth):
    created = client.post("/api/api-keys", json={"name": "CI"}, headers=auth).json()
    assert created["key"].startswith("agx_")
    key_auth = {"Authorization": f"Bearer {created['key']}"}
    assert client.get("/api/agents", headers=key_auth).status_code == 200

    listed = client.get("/api/api-keys", headers=auth).json()
    assert "key" not in listed[0]  # the full key is only shown once

    client.delete(f"/api/api-keys/{created['id']}", headers=auth)
    assert client.get("/api/agents", headers=key_auth).status_code == 401


def test_users_cannot_see_each_others_agents(client, auth):
    agent = create_agent(client, auth)
    other = signup(client, "eve@example.com")
    assert client.get(f"/api/agents/{agent['id']}", headers=other).status_code == 404
    assert client.get("/api/agents", headers=other).json() == []
    assert client.delete(f"/api/agents/{agent['id']}", headers=other).status_code == 404


def test_hosted_postgres_urls_use_the_installed_driver():
    from app.config import Settings

    neon = "postgresql://owner:secret@ep-x.neon.tech/neondb?sslmode=require"
    assert Settings(DATABASE_URL=neon).DATABASE_URL == "postgresql+psycopg://owner:secret@ep-x.neon.tech/neondb?sslmode=require"
    assert Settings(DATABASE_URL="postgres://u:p@h/db").DATABASE_URL == "postgresql+psycopg://u:p@h/db"
    assert Settings(DATABASE_URL="sqlite:///local.db").DATABASE_URL == "sqlite:///local.db"
