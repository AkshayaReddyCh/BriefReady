"""Project-bound visual rounds and client-only capabilities."""

import re
import smtplib
import ssl
from email.message import EmailMessage
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from postgrest.exceptions import APIError
from pydantic import Field, HttpUrl, TypeAdapter, field_validator, model_validator

from app.api.v1.projects import DB, Body, Config, Project, one
from app.api.v1.sharing import latest, origin
from app.core.security import generate_opaque_token, hash_token
from app.services.design import catalogue, freeze, recommend

router = APIRouter(prefix="/api/v1", tags=["Design alignment"])
ROOT = "/projects/{pid}/design"
Text = Annotated[str, Field(max_length=2000)]
Element = Annotated[str, Field(min_length=1, max_length=200)]
Token = Annotated[str, Field(pattern=r"^[a-zA-Z0-9_-]{32,128}$")]
Number = Annotated[int, Field(strict=True, ge=1, le=2147483647)]
URL = TypeAdapter(HttpUrl)


class Reference(Body):
    id: str = Field(pattern=r"^[a-z0-9-]{1,64}$")
    version: Number


class Selection(Body):
    references: list[Reference] = Field(default_factory=list, max_length=12)

    @field_validator("references")
    @classmethod
    def unique(cls, refs):
        if len({r.id for r in refs}) != len(refs):
            raise ValueError("Duplicate design reference.")
        return refs


class Offer(Selection):
    action: Literal["offer"]
    version: Number
    link_id: UUID


class Skip(Body):
    action: Literal["skip", "reuse"]
    version: Number


class Proposal(Selection):
    action: Literal["propose"]
    version: Number
    revision: int = Field(strict=True, ge=0, le=2147483646)
    direction: Text = Field(min_length=1)
    feasibility: Text = ""


class Vote(Body):
    action: Literal["approve", "reject"]
    revision: Number
    reason: Text = ""


class OwnerVote(Vote):
    version: Number


class Revoke(Body):
    action: Literal["revoke"]
    version: Number
    revision: Number


class Invite(Body):
    version: Number
    revision: Number
    recipient: str | None = Field(None, max_length=254)


class Access(Body):
    token: Token


class ClientVote(Vote):
    token: Token


class ClientRead(Access):
    action: Literal["read"]


class Preferences(Selection):
    token: Token
    revision_id: UUID
    choice: Literal["selected", "none", "undecided", "recommend"]
    overall: Text = ""
    liked: list[Element] = Field(default_factory=list, max_length=12)
    disliked: list[Element] = Field(default_factory=list, max_length=12)
    changes: Text = ""
    comments: Text = ""
    urls: list[str] = Field(default_factory=list, max_length=5)

    @model_validator(mode="after")
    def coherent(self):
        if bool(self.references) != (self.choice == "selected"):
            raise ValueError("Choose references only for a selection.")
        for value in self.urls:
            if not re.match(r"^https?://[^/\\?#\s]+", value, re.I) or re.search(
                r"[\s\\\x00-\x1f]", value
            ):
                raise ValueError("Expected a complete HTTP or HTTPS URL.")
            url = URL.validate_python(value)
            if url.username or url.password or not url.host:
                raise ValueError("No credentials in reference URLs.")
        return self


def action(db, data, project=None, token=None, *, optional=False):
    owner = project or {}
    try:
        result = (
            db.rpc(
                "design_action",
                {
                    "p_id": owner.get("id"),
                    "p_owner": owner.get("freelancer_id"),
                    "p_guest": owner.get("guest_session_id"),
                    "p_digest": hash_token(token) if token else None,
                    "p_data": data,
                },
            )
            .execute()
            .data
        )
    except APIError as exc:
        # Older deployments have no Studio function. Never hide other database failures.
        if (
            optional
            and exc.code in {"PGRST202", "42883"}
            and "design_action" in exc.message
        ):
            return None
        raise HTTPException(503, "Design alignment unavailable.") from None
    if "error" in result:
        code = result["error"]
        raise HTTPException(
            code,
            {
                404: "Design round unavailable.",
                409: "Decision changed or already submitted. Refresh.",
                410: "Access closed or expired.",
                422: "Reference not offered in this revision.",
            }[code],
        )
    return result


def brief_design(db, project, readiness):
    state = action(
        db,
        {"action": "read", "version": project["current_version_number"]},
        project,
        optional=True,
    )
    if state is None:
        return {}
    pending = state["status"] not in {"not_started", "not_applicable", "agreed"}
    readiness["visual_status"] = state["status"]
    if pending:
        readiness["ready"] = False
    return {
        "design": state,
        "approved_visual_direction": {
            k: v for k, v in state["proposal"].items() if k != "feasibility"
        }
        if state["status"] == "agreed"
        else None,
    }


@router.get("/design/references")
def references():
    return {"references": catalogue()}


@router.get(ROOT + "/recommendations")
def recommendations(p: Project, db: DB):
    return recommend(
        latest(db, p) if p["latest_analysis_id"] else {"source": p["original_request"]}
    )


@router.get(ROOT)
def read(p: Project, db: DB, version: int | None = Query(None, ge=1, le=2147483647)):
    return action(
        db, {"action": "read", "version": version or p["current_version_number"]}, p
    )


@router.post(ROOT)
def write(body: Offer | Skip | Proposal | OwnerVote | Revoke, p: Project, db: DB):
    data = body.model_dump(mode="json")
    if isinstance(body, Offer):
        data.pop("references")
        data["offered"] = freeze(body.references)
    return action(db, data, p)


@router.post("/portal/design/open")
def open_offer(body: Access, db: DB):
    return action(db, {"action": "open"}, token=body.token)


@router.post("/portal/design/preferences")
def submit(body: Preferences, db: DB):
    return action(
        db,
        {**body.model_dump(mode="json", exclude={"token"}), "action": "preferences"},
        token=body.token,
    )


@router.post("/portal/design/approval")
def approval(body: ClientRead | ClientVote, db: DB):
    return action(db, body.model_dump(mode="json", exclude={"token"}), token=body.token)


@router.post(ROOT + "/invite")
def invite(body: Invite, p: Project, db: DB, settings: Config):
    if not settings.smtp_host or not settings.smtp_sender:
        raise HTTPException(503, "Configure SMTP for private visual approvals.")
    base, _ = origin(settings)
    recipient = body.recipient
    if p["freelancer_id"]:
        if recipient is not None or not p["client_id"]:
            raise HTTPException(409, "Use the assigned client's email.")
        recipient = one(
            db.table("clients")
            .select("email")
            .eq("id", p["client_id"])
            .eq("freelancer_id", p["freelancer_id"])
        )["email"]
    recipient = (recipient or "").strip().lower()
    if (
        not re.fullmatch(r"[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}", recipient)
        or len(recipient) > 254
    ):
        raise HTTPException(422, "Client email required.")
    payload = {**body.model_dump(), "recipient": recipient}
    expiry = action(db, {**payload, "action": "check_invite"}, p)
    raw = generate_opaque_token()
    msg = EmailMessage()
    msg["From"] = settings.smtp_sender
    msg["To"] = recipient
    msg["Subject"] = "BriefReady | Review the proposed visual direction"
    msg.set_content(
        f"Review visual revision {body.revision} privately. Do not forward.\n"
        f"Expires {expiry['expires_at']}\n{base}/design#token={raw}"
    )
    try:
        with smtplib.SMTP_SSL(
            settings.smtp_host,
            settings.smtp_port,
            context=ssl.create_default_context(),
            timeout=10,
        ) as mail:
            if settings.smtp_username:
                mail.login(settings.smtp_username, settings.smtp_password)
            if mail.send_message(msg):
                raise smtplib.SMTPException("Recipient refused")
    except (OSError, smtplib.SMTPException):
        raise HTTPException(502, "Invitation delivery failed.") from None
    # Recheck ownership, revision, expiry and recipient after the network operation.
    action(db, {**payload, **expiry, "action": "invite", "digest": hash_token(raw)}, p)
    return expiry
