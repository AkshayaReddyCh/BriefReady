"""Owner-scoped REST resources. Service credentials never determine the actor."""

from datetime import datetime, timezone
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from postgrest.exceptions import APIError
from pydantic import BaseModel, ConfigDict, Field

from app.api.v1.auth import _get_gateway
from app.core.config import Settings, get_settings
from app.core.security import (
    GUEST_COOKIE_NAME,
    GUEST_CSRF_COOKIE_NAME,
    AuthenticatedUser,
    get_current_freelancer,
    get_optional_freelancer,
    verify_csrf_token,
)
from app.database.client import ConflictError, OwnershipError, SupabaseGateway
from app.database.repositories import GuestSessionRepository

router = APIRouter(prefix="/api/v1", tags=["Projects"])
DB = Annotated[SupabaseGateway, Depends(_get_gateway)]
User = Annotated[AuthenticatedUser, Depends(get_current_freelancer)]
Config = Annotated[Settings, Depends(get_settings)]
Name = Annotated[str, Field(min_length=1, max_length=180, pattern=r"\S")]
Status = Literal["Active", "Completed", "Archived"]


def now():
    return datetime.now(timezone.utc).isoformat()


def execute(query):
    try:
        return query.execute().data
    except APIError as exc:
        if exc.code in ("23503", "23505", "P0001", "40001", "40P01"):
            raise HTTPException(409, "State changed or action unavailable. Refresh and retry.") from None
        raise HTTPException(503, "Database operation unavailable. Verify migrations.") from None


def one(query):
    rows = execute(query)
    if not rows:
        raise HTTPException(404, "Record unavailable.")
    return rows[0]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ClientEdit(Body):
    name: Name | None = None
    company: str | None = Field(None, max_length=180)
    email: str | None = Field(None, max_length=254, pattern=r"^$|^[^@\s]+@[^@\s]+\.[^@\s]+$")
    phone: str | None = Field(None, max_length=50)
    notes: str | None = Field(None, max_length=4000)
    archived: bool | None = Field(None, strict=True)


class ClientCreate(ClientEdit):
    name: Name


class ProjectEdit(Body):
    name: Name | None = None
    description: str | None = Field(None, max_length=4000)
    status: Status | None = None
    client_id: UUID | None = None


class ProjectCreate(Body):
    name: Name
    description: str = Field("", max_length=4000)
    original_request: str = Field(min_length=1, max_length=12000, pattern=r"\S")


class Page:
    def __init__(
        self,
        offset: int = Query(0, ge=0),
        limit: int = Query(25, ge=1, le=100),
        search: str = Query("", max_length=100),
    ):
        self.offset, self.limit, self.search = offset, limit, search.strip()

    def get(self, query, order="created_at"):
        if self.search:
            text = self.search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            query = query.ilike("name", "%" + text + "%")
        res = (
            query.order(order, desc=True)
            .order("id")
            .range(self.offset, self.offset + self.limit - 1)
            .execute()
        )
        return dict(items=res.data, total=res.count, offset=self.offset, limit=self.limit)


Pages = Annotated[Page, Depends()]


def client(db, user, cid):
    return one(db.table("clients").select("*").eq("freelancer_id", user.id).eq("id", str(cid)))


def active_client(db, user, cid):
    if client(db, user, cid)["archived_at"]:
        raise HTTPException(409, "Restore the client first.")


def guest_id(request, db, settings):
    token = request.cookies.get(GUEST_COOKIE_NAME)
    if not token:
        raise HTTPException(401, "Guest session required.")
    if request.method not in ("GET", "HEAD"):
        verify_csrf_token(request.cookies.get(GUEST_CSRF_COOKIE_NAME), request.headers.get("x-csrf-token"))
    try:
        return GuestSessionRepository(db, settings).validate_session(token)["id"]
    except (ConflictError, OwnershipError):
        raise HTTPException(401, "Guest session expired or invalid.") from None


def owned(
    pid: UUID,
    request: Request,
    db: DB,
    settings: Config,
    user: Annotated[AuthenticatedUser | None, Depends(get_optional_freelancer)],
):
    if not user and not request.cookies.get(GUEST_COOKIE_NAME):
        raise HTTPException(401, "Sign in again or restore your guest session.")
    q = db.table("projects").select("*").eq("id", str(pid))
    if user:
        q = q.eq("freelancer_id", user.id)
    else:
        q = q.eq("guest_session_id", guest_id(request, db, settings))
    return one(q)


Project = Annotated[dict, Depends(owned)]


def scoped(db, table, p):
    return db.table(table).select("*").eq("project_id", p["id"])


def commit(db, p, action, payload):
    return execute(
        db.rpc(
            "project_write",
            dict(
                p_id=p["id"],
                p_owner=p["freelancer_id"],
                p_guest=p["guest_session_id"],
                p_action=action,
                p_body=payload,
            ),
        )
    )


def client_fields(body):
    values = body.model_dump(exclude_none=True)
    if "archived" in values:
        values["archived_at"] = now() if values.pop("archived") else None
    if not values:
        raise HTTPException(422, "Empty update.")
    return values


@router.post("/clients", status_code=201)
def add_client(body: ClientCreate, user: User, db: DB):
    return one(db.table("clients").insert(dict(**client_fields(body), freelancer_id=user.id)))


@router.get("/clients")
def clients(user: User, db: DB, page: Pages, archived: bool = False):
    q = db.table("clients").select("*", count="exact").eq("freelancer_id", user.id)
    return page.get(q.not_.is_("archived_at", "null") if archived else q.is_("archived_at", "null"))


@router.get("/clients/{cid}")
def read_client(cid: UUID, user: User, db: DB):
    return client(db, user, cid)


@router.patch("/clients/{cid}")
def edit_client(cid: UUID, body: ClientEdit, user: User, db: DB):
    return one(
        db.table("clients").update(client_fields(body)).eq("id", str(cid)).eq("freelancer_id", user.id)
    )


@router.post("/clients/{cid}/projects", status_code=201)
def create_project(cid: UUID, body: ProjectCreate, user: User, db: DB):
    active_client(db, user, cid)
    return one(
        db.table("projects").insert(dict(**body.model_dump(), client_id=str(cid), freelancer_id=user.id))
    )


@router.post("/projects", status_code=201)
def create_standalone_project(body: ProjectCreate, user: User, db: DB):
    return one(db.table("projects").insert(dict(**body.model_dump(), freelancer_id=user.id)))


@router.get("/projects")
@router.get("/clients/{cid}/projects")
def projects(user: User, db: DB, page: Pages, cid: UUID | None = None, status: Status | None = None):
    q = db.table("projects").select("*", count="exact").eq("freelancer_id", user.id)
    if cid:
        client(db, user, cid)
        q = q.eq("client_id", str(cid))
    if status:
        q = q.eq("status", status)
    return page.get(q, "updated_at")


@router.post("/guest/project", status_code=201)
def create_guest_project(body: ProjectCreate, request: Request, db: DB, settings: Config):
    gid = guest_id(request, db, settings)
    return one(db.table("projects").insert(dict(**body.model_dump(), guest_session_id=gid)))


@router.get("/guest/project")
def current_guest_project(request: Request, db: DB, settings: Config, optional: bool = False):
    try:
        gid = guest_id(request, db, settings)
    except HTTPException as exc:
        if optional and exc.status_code == 401:
            return None
        raise
    query = db.table("projects").select("*").eq("guest_session_id", gid)
    if optional:
        rows = execute(query)
        return rows[0] if rows else None
    return one(query)


@router.get("/projects/{pid}")
def detail(p: Project):
    return p


@router.patch("/projects/{pid}")
def edit_project(pid: UUID, body: ProjectEdit, user: User, db: DB):
    values = body.model_dump(mode="json", exclude_none=True)
    if not values:
        raise HTTPException(422, "Empty update.")
    if body.client_id:
        active_client(db, user, body.client_id)
    if body.status:
        values["archived_at"] = now() if body.status == "Archived" else None
        if body.status != "Archived":
            values["completed_at"] = now() if body.status == "Completed" else None
    return one(db.table("projects").update(values).eq("id", str(pid)).eq("freelancer_id", user.id))


@router.get("/dashboard")
def dashboard(user: User, db: DB):
    from app.api.v1.design import action

    data = execute(db.rpc("freelancer_dashboard", {"p_owner": user.id}))
    summary = action(db, {"action": "dashboard"}, {"freelancer_id": user.id}, optional=True)
    if summary is not None:
        data["visual_pending"] = summary["pending"]
        for row in data.get("recent") or []:
            row["visual_status"] = summary["statuses"].get(row["id"], "not_started")
    return data


@router.get("/notifications")
def notifications(user: User, db: DB, offset: int = Query(0, ge=0), limit: int = Query(25, ge=1, le=100)):
    return Page(offset, limit, "").get(
        db.table("notifications").select("*", count="exact").eq("freelancer_id", user.id)
    )


@router.patch("/notifications/{nid}")
def mark_read(nid: UUID, user: User, db: DB):
    return one(
        db.table("notifications").update({"is_read": True}).eq("id", str(nid)).eq("freelancer_id", user.id)
    )
