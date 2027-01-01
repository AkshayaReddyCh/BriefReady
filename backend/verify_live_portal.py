"""Opt-in test for the deployed portal read/submission RPC using just one temporary guest tree."""

import os
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.security import generate_opaque_token, hash_token
from app.database.client import SupabaseGateway
from app.main import app
from app.services.analysis import analyse


def check():
    cfg = get_settings()
    if (
        os.environ.get("BR_TEST_PROJECT") != "kwhpgwhcccxbzmmmwsyn"
        or cfg.supabase_url != "https://kwhpgwhcccxbzmmmwsyn.supabase.co"
    ):
        raise SystemExit("Explicit test project required.")
    db = SupabaseGateway(cfg)
    guest = TestClient(app)
    portal = TestClient(app)
    session = guest.post("/api/v1/auth/guest").json()
    gid = session["session_id"]
    guest.headers.update({"X-CSRF-Token": session["csrf_token"]})

    def insert(table, **row):
        return db.table(table).insert(row).execute().data[0]

    try:
        source = "We need a bakery website. Maybe online ordering."
        p = guest.post(
            "/api/v1/guest/project", json={"name": "Portal test", "original_request": source}
        ).json()
        pid = p["id"]
        questions = analyse(source, None).model_dump()["questions"]
        qid = insert("questionnaires", project_id=pid)["id"]
        rev = insert(
            "questionnaire_revisions",
            questionnaire_id=qid,
            revision_number=1,
            snapshot={"title": "Questions", "questions": questions},
        )

        def share(hours):
            token = generate_opaque_token()
            link = insert(
                "questionnaire_share_links",
                questionnaire_id=qid,
                revision_id=rev["id"],
                project_id=pid,
                guest_session_id=gid,
                token_digest=hash_token(token),
                expires_at=(datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat(),
            )
            return token, link

        token, link = share(2)
        data = portal.post("/api/v1/portal/open", json={"token": token}).json()
        assert set(data) == {"title", "language", "labels", "questions", "revision_id"}
        payload = dict(
            token=token,
            language="te",
            revision_id=rev["id"],
            answers=[
                dict(question_canonical_id=q["id"], selected_option_values=["__unsure__"])
                for q in questions
                if not q["when"]
            ],
        )
        path = "/api/v1/portal/submit"
        assert (
            portal.post(path, json=dict(payload, answers=[dict(question_canonical_id="unknown")])).status_code
            == 422
        )
        receipt = portal.post(path, json=payload)
        assert receipt.status_code == 201, receipt.status_code
        assert portal.post(path, json=payload).status_code == 410
        sid = receipt.json()["receipt_id"]
        event = guest.get(f"/api/v1/projects/{pid}/responses/{sid}").json()
        assert len(event["answers"]) == len(payload["answers"]) and event["answer_language"] == "te"
        assert guest.get("/api/v1/guest/project").json()["questionnaire_status"] == "Client Updated"
        for table in ["notifications", "activity_history"]:
            assert db.table(table).select("id").eq("project_id", pid).execute().data
        expired, _ = share(-1)
        assert portal.post("/api/v1/portal/open", json={"token": expired}).status_code == 410
        revoked, row = share(1)
        db.table("questionnaire_share_links").update({"status": "Revoked"}).eq("id", row["id"]).execute()
        assert portal.post("/api/v1/portal/open", json={"token": revoked}).status_code == 410
        print(
            "Portal projection, invalid input, real submission, receipt, status, notification, activity, duplicate, expired and revoked checks passed"
        )
    finally:
        db.table("guest_sessions").delete().eq("id", gid).execute()
        assert not db.table("projects").select("id").eq("guest_session_id", gid).execute().data
        print("Removed temporary portal fixture")


if __name__ == "__main__":
    check()
