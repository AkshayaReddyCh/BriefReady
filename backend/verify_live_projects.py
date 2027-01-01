"""Opt-in transient Supabase checks. No outbound email. Never supply production user IDs."""

import os
import secrets
from uuid import uuid4

from fastapi.testclient import TestClient
from supabase import create_client

from app.core.config import get_settings
from app.main import app


def check():
    cfg = get_settings()
    if (
        os.environ.get("BR_TEST_PROJECT") != "kwhpgwhcccxbzmmmwsyn"
        or cfg.supabase_url != "https://kwhpgwhcccxbzmmmwsyn.supabase.co"
    ):
        raise SystemExit("Explicit test project required.")
    admin = create_client(cfg.supabase_url, cfg.supabase_secret_key)
    users = []
    guests = []
    sessions = []
    try:
        for _ in range(2):
            login = dict(
                email=f"briefready-test-{uuid4().hex}@example.com", password=secrets.token_urlsafe(30)
            )
            user = admin.auth.admin.create_user({**login, "email_confirm": True}).user
            users.append(user.id)
            sdk = create_client(cfg.supabase_url, cfg.supabase_publishable_key)
            session = sdk.auth.sign_in_with_password(login).session
            sessions.append(sdk)
            api = TestClient(app, headers={"Authorization": "Bearer " + session.access_token})
            assert api.get("/api/v1/auth/me").json()["profile_initialized"]
            assert api.patch("/api/v1/profile", json={"full_name": "Temporary tester"}).status_code == 200
            assert api.get("/api/v1/profile").json()["full_name"] == "Temporary tester"
            if len(users) == 1:
                a = api
            else:
                b = api
        print("Two password sessions and profile preservation passed")
        base = "/api/v1/clients"
        for i in range(2):
            c = a.post(base, json={"name": f"Test client {i}"}).json()
            url = base + "/" + c["id"]
            assert b.get(url).status_code == 404
            for j in range(2):
                project = a.post(
                    url + "/projects", json={"name": f"Site {j}", "original_request": "Bakery site"}
                ).json()
                path = "/api/v1/projects/" + project["id"]
                assert b.get(path).status_code == 404
                assert b.patch(path, json={"name": "No"}).status_code == 404
                assert not sessions[1].table("projects").select("id").eq("id", project["id"]).execute().data
                for status in ("Completed", "Active", "Archived", "Active"):
                    assert a.patch(path, json={"status": status}).json()["status"] == status
            assert a.get(url + "/projects").json()["total"] == 2
            assert a.patch(url, json={"archived": True}).status_code == 200
            assert a.patch(url, json={"archived": False}).status_code == 200
        assert a.get(base + "?search=Test&limit=1").json()["total"] == 2
        print("Client/project CRUD, lifecycle, pagination and direct RLS isolation passed")
        g, h = TestClient(app), TestClient(app)
        for browser in (g, h):
            guest = browser.post("/api/v1/auth/guest").json()
            guests.append(guest["session_id"])
            browser.headers.update({"X-CSRF-Token": guest["csrf_token"]})
        project = g.post(
            "/api/v1/guest/project", json={"name": "Guest", "original_request": "Portfolio website"}
        ).json()
        pid = project["id"]
        assert h.get("/api/v1/projects/" + pid).status_code == 404
        assert g.get("/api/v1/guest/project").json()["id"] == pid
        assert h.post("/api/v1/portal/open", json={"token": secrets.token_urlsafe()}).status_code == 404
        g.headers.update({"Authorization": a.headers["Authorization"]})
        assert (
            g.post("/api/v1/auth/guest/transfer", json={"project_id": pid, "confirm": False}).status_code
            == 400
        )
        assert (
            g.post("/api/v1/auth/guest/transfer", json={"project_id": pid, "confirm": True}).status_code
            == 200
        )
        assert b.get("/api/v1/projects/" + pid).status_code == 404
        assert a.get("/api/v1/projects/" + pid).status_code == 200
        print("Guest isolation, invalid portal token and confirmed transfer passed")
    finally:
        for sdk in sessions:
            try:
                sdk.auth.sign_out()
            except Exception:
                print("Signout failed, removing temporary auth fixture")
        for gid in guests:
            admin.table("guest_sessions").delete().eq("id", gid).execute()
        for uid in users:
            admin.auth.admin.delete_user(uid)
        if users:
            assert not admin.table("freelancer_profiles").select("id").in_("id", users).execute().data
        print("Removed temporary fixtures", len(users), len(guests))


if __name__ == "__main__":
    check()
