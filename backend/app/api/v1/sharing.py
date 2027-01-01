"""Revision-bound public portal. Browser tokens travel in fragments then POST bodies."""

from datetime import datetime, timezone
from urllib.parse import quote, urlsplit
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from app.api.v1.projects import (
    DB,
    Body,
    Config,
    Name,
    Project,
    User,
    commit,
    execute,
    guest_id,
    one,
    scoped,
)
from app.core.security import generate_opaque_token, hash_token
from app.schemas.analysis import LanguageCode, Question
from app.services.portal import (
    Answer,
    present,
    require,
    validate_answers,
    validate_questions,
)

router = APIRouter(prefix="/api/v1", tags=["Questionnaires"])
ROOT = "/projects/{pid}/questionnaires"


class Draft(Body):
    title: Name = "Client questionnaire"
    questions: list[Question] | None = Field(None, max_length=80)
    updated_at: datetime | None = None


@router.post("/questionnaires/translate")
def account_preview(body: Draft, user: User, settings: Config, language: LanguageCode):
    require(body.questions and all(q.language_code == "en" for q in body.questions))
    return present(body.model_dump(), language, settings)


@router.post("/guest/questionnaires/translate")
def preview(body: Draft, language: LanguageCode, request: Request, db: DB, settings: Config):
    guest_id(request, db, settings)
    require(body.questions and all(q.language_code == "en" for q in body.questions))
    return present(body.model_dump(), language, settings)


class Publish(Body):
    language: LanguageCode = "en"
    updated_at: datetime
    hours: int = Field(default=72, ge=1, le=720, strict=True)


class Access(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(min_length=32, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")
    language: LanguageCode = "en"


class Submission(Access):
    revision_id: UUID
    answers: list[Answer] = Field(min_length=1, max_length=80)


def latest(db, p):
    if not p["latest_analysis_id"]:
        raise HTTPException(409, "Save an analysis first.")
    return one(scoped(db, "ai_analyses", p).eq("id", p["latest_analysis_id"]))["raw_snapshot"]


@router.get(ROOT)
def questionnaires(p: Project, db: DB):
    return execute(scoped(db, "questionnaires", p).order("created_at", desc=True))


@router.post(ROOT)
@router.put(ROOT + "/{qid}")
def save_draft(body: Draft, p: Project, db: DB, qid: UUID | None = None):
    current = latest(db, p)
    questions = (
        body.questions
        if body.questions is not None
        else [Question.model_validate(q) for q in current["questions"]]
    )
    validate_questions(questions)
    valid = {f["id"] for f in current["requirements"]} | {q["requirement"] for q in current["questions"]}
    require(
        all(q.language_code == "en" and q.requirement in valid for q in questions),
        "Use canonical questions from this analysis.",
    )
    if qid:
        require(body.updated_at, "Draft timestamp required.")
    return commit(
        db,
        p,
        "draft",
        dict(
            body.model_dump(mode="json"),
            id=str(qid) if qid else None,
            analysis_id=p["latest_analysis_id"],
            questions=[q.model_dump() for q in questions],
        ),
    )


def draft(db, p, qid):
    return one(scoped(db, "questionnaires", p).eq("id", str(qid)))


@router.get(ROOT + "/{qid}")
def questionnaire(qid: UUID, p: Project, db: DB):
    q = draft(db, p, qid)
    q["revisions"] = execute(
        db.table("questionnaire_revisions")
        .select("*")
        .eq("questionnaire_id", str(qid))
        .order("revision_number")
    )
    q["links"] = execute(
        db.table("questionnaire_share_links")
        .select("id,revision_id,status,expires_at,submitted_at,revoked_at")
        .eq("project_id", p["id"])
        .eq("questionnaire_id", str(qid))
    )
    return q


@router.post(ROOT + "/{qid}/translate")
def translate(qid: UUID, p: Project, db: DB, settings: Config, language: LanguageCode):
    q = draft(db, p, qid)
    return present(dict(title=q["title"], questions=q["draft"]), language, settings)


def origin(settings):
    u = urlsplit(settings.app_origin)
    local = u.hostname in ("localhost", "127.0.0.1")
    if (
        not u.hostname
        or u.path
        or u.query
        or u.fragment
        or u.username
        or (u.scheme != "https" and not (settings.app_env == "development" and local and u.scheme == "http"))
    ):
        raise HTTPException(503, "Configure a valid application origin.")
    return settings.app_origin, local


@router.post(ROOT + "/{qid}/publish", status_code=201)
def publish(qid: UUID, body: Publish, p: Project, db: DB, settings: Config):
    base, local = origin(settings)
    token = generate_opaque_token()
    link = commit(db, p, "publish", dict(body.model_dump(mode="json", exclude={"language"}), id=str(qid), digest=hash_token(token)))
    url = base + "/questionnaire#token=" + token
    if body.language != "en":
        url += "&lang=" + body.language
    encoded = quote("Please review these project questions: " + url, safe="")
    return dict(
        link=link,
        url=url,
        local_only=local,
        compose=dict(
            whatsapp="https://wa.me/?text=" + encoded,
            gmail="https://mail.google.com/mail/?view=cm&body=" + encoded,
            email="mailto:?body=" + encoded,
        ),
    )


@router.delete("/projects/{pid}/links/{link_id}")
def revoke(link_id: UUID, p: Project, db: DB):
    return commit(db, p, "revoke", {"id": str(link_id)})


def public_revision(db, token):
    link = one(db.table("questionnaire_share_links").select("*").eq("token_digest", hash_token(token)))
    now = datetime.now(timezone.utc)
    if link["status"] != "Pending" or link["revoked_at"] or datetime.fromisoformat(link["expires_at"]) <= now:
        raise HTTPException(410, "Questionnaire closed.")
    if link["guest_session_id"]:
        one(
            db.table("guest_sessions")
            .select("id")
            .eq("id", link["guest_session_id"])
            .eq("status", "active")
            .gt("expires_at", now.isoformat())
        )
    revision = one(
        db.table("questionnaire_revisions")
        .select("id,snapshot")
        .eq("id", link["revision_id"])
        .eq("questionnaire_id", link["questionnaire_id"])
    )
    return revision


@router.post("/portal/open")
def portal(body: Access, db: DB, settings: Config):
    revision = public_revision(db, body.token)
    return dict(revision_id=revision["id"], **present(revision["snapshot"], body.language, settings))


@router.post("/portal/play")
def portal_play(body: Access, db: DB):
    """Read-only, token-bound client product walkthrough. Zero private notes or owner IDs."""
    from app.services.journey import journey

    link = one(db.table("questionnaire_share_links").select("*").eq("token_digest", hash_token(body.token)))
    now = datetime.now(timezone.utc)
    if link["status"] != "Pending" or link["revoked_at"] or datetime.fromisoformat(link["expires_at"]) <= now:
        raise HTTPException(410, "Questionnaire closed.")
    if link["guest_session_id"]:
        one(
            db.table("guest_sessions")
            .select("id")
            .eq("id", link["guest_session_id"])
            .eq("status", "active")
            .gt("expires_at", now.isoformat())
        )
    project = one(db.table("projects").select("id,latest_analysis_id,freelancer_id,guest_session_id").eq("id", link["project_id"]))
    if not project.get("latest_analysis_id"):
        raise HTTPException(404, "Walkthrough unavailable for this link.")
    analysis = latest(db, project)
    raw = journey(analysis)
    # Strip internal/private fields; return client-safe visual journey only.
    safe_nodes = [
        {
            "id": n["id"],
            "actor": n.get("actor", ""),
            "action": n.get("action", ""),
            "response": n.get("response", ""),
            "requirement": n.get("requirement", ""),
            "kind": n.get("kind", "step"),
            "pause": bool(n.get("pause", False)),
        }
        for n in raw.get("nodes", [])
    ]
    safe_edges = [
        {
            "source": e["source"],
            "target": e["target"],
            "label": e.get("label", ""),
            "kind": e.get("kind", ""),
        }
        for e in raw.get("edges", [])
    ]
    return {
        "entry": raw.get("entry", ""),
        "actors": raw.get("actors", []),
        "nodes": safe_nodes,
        "edges": safe_edges,
        "excluded": raw.get("excluded", []),
    }


@router.post("/portal/submit", status_code=201)
def submit(body: Submission, db: DB):
    rev = public_revision(db, body.token)
    require(str(body.revision_id) == rev["id"], "Revision mismatch.")
    validate_answers([Question.model_validate(q) for q in rev["snapshot"]["questions"]], body.answers)
    receipt = execute(
        db.rpc(
            "submit_client_questionnaire",
            dict(
                p_token_digest=hash_token(body.token),
                p_answer_language=body.language,
                p_answers=[a.model_dump() for a in body.answers],
            ),
        )
    )
    return dict(receipt_id=receipt, status="submitted")


@router.get("/projects/{pid}/responses")
def responses(p: Project, db: DB):
    return execute(scoped(db, "client_submissions", p).order("submitted_at", desc=True))


@router.get("/projects/{pid}/responses/{sid}")
def response_detail(sid: UUID, p: Project, db: DB):
    row = one(scoped(db, "client_submissions", p).eq("id", str(sid)))
    row["snapshot"] = one(
        db.table("questionnaire_revisions").select("snapshot").eq("id", row["revision_id"])
    )["snapshot"]
    row["answers"] = execute(db.table("client_answers").select("*").eq("submission_id", str(sid)))
    return row
