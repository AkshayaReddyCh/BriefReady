"""Two-stage review. Never accept a caller-provided snapshot as an analysis."""

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import Field

from app.api.v1.projects import (
    DB,
    Body,
    Config,
    Name,
    Project,
    commit,
    execute,
    one,
    scoped,
)
from app.api.v1.router import guest_analysis
from app.api.v1.design import brief_design
from app.api.v1.sharing import latest, response_detail
from app.schemas.analysis import Request
from app.services.journey import changes, comparison, journey
from app.services.portal import OTHER, UNSURE, require

router = APIRouter(prefix="/api/v1/projects/{pid}", tags=["Analysis and versions"])


class Review(Body):
    label: Name = "Requirements review"
    clarification: str = Field("", max_length=5000)
    submission_id: UUID | None = None
    mode: Literal["rules", "gemini"] = "gemini"


class Resource(Body):
    id: UUID | None = None
    name: Name
    owner_role: Literal["client", "freelancer"]
    is_required: bool = Field(strict=True)
    is_received: bool = Field(False, strict=True)
    notes: str = Field("", max_length=1000)


class Brief(Body):
    summary: str = Field("", max_length=5000)
    acceptance: list[Name] = Field(default_factory=list, max_length=50)
    client_responsibilities: list[Name] = Field(default_factory=list, max_length=50)
    freelancer_responsibilities: list[Name] = Field(default_factory=list, max_length=50)
    constraints: list[Name] = Field(default_factory=list, max_length=50)


def clarification_lines(record, original_questions):
    questions = {q["id"]: q for q in record["snapshot"]["questions"]}
    for answer in sorted(record["answers"], key=lambda a: a["question_canonical_id"]):
        q = questions[answer["question_canonical_id"]]
        choices = answer["selected_option_values"]
        if UNSURE in choices:
            continue
        parts = [s for s in choices if s != OTHER]
        if answer["custom_answer_text"]:
            parts.append(answer["custom_answer_text"])
        value = "; ".join(parts)
        canonical = any(
            x["id"] == q["id"]
            and x["label"] == q["label"]
            and x["options"] == q["options"]
            and x["requirement"] == q["requirement"]
            for x in original_questions
        )
        if (
            canonical
            and q["requirement"] == "r_ordering"
            and value in ("Yes", "No")
            and "not " not in q["label"].lower()
        ):
            value = "Online ordering is required." if value == "Yes" else "No online ordering."
        yield q, answer, value, canonical


def version(db, p, number):
    return one(scoped(db, "project_versions", p).eq("version_number", number))


@router.post("/reviews", status_code=201)
def review(body: Review, p: Project, db: DB, settings: Config):
    old = latest(db, p) if p["latest_analysis_id"] else None
    source = old["source"] if old else p["original_request"]
    sources = (
        version(db, p, p["current_version_number"])["context"]["sources"]
        if old
        else [dict(kind="original", start=0, end=len(source))]
    )
    if body.submission_id:
        record = response_detail(body.submission_id, p, db)
        if record["applied_version"]:
            raise HTTPException(409, "Already applied.")
        for q, answer, value, canonical in clarification_lines(record, old["questions"] if old else []):
            start = len(source)
            source += "\nClient final decision (" + q["requirement"] + "): " + value
            sources.append(
                dict(
                    kind="answer",
                    start=start,
                    end=len(source),
                    question=q["id"],
                    label=q["label"],
                    requirement=q["requirement"],
                    answer_start=len(source) - len(value),
                    selection=answer["selected_option_values"]
                    if canonical and not answer["custom_answer_text"]
                    else [],
                    answer_id=answer["id"],
                    language=answer["answer_language"],
                    submission_id=record["id"],
                )
            )
    if body.clarification:
        start = len(source)
        source += "\n" + body.clarification
        sources.append(dict(kind="manual", start=start, end=len(source)))
    require(len(source) <= 12000, "Combined request exceeds 12,000 characters.")
    if old and source == old["source"]:
        raise HTTPException(409, "No new clarification. Existing version retained.")
    result = guest_analysis(Request(source=source), Response(), settings, body.mode)
    if old:
        from app.services.clarifications import reconcile

        result = reconcile(result, sources, old)
    a = result.model_dump(mode="json")
    delta = changes(old["requirements"] if old else [], a["requirements"])
    affected = {d["id"] for d in delta}
    for _ in range(len(a["requirements"])):
        previous = len(affected)
        affected.update(f["id"] for f in a["requirements"] if affected.intersection(f["dependencies"]))
        if len(affected) == previous:
            break
    graph = journey(a)
    payload = dict(
        analysis=a,
        label=body.label,
        base=p["latest_analysis_id"],
        sources=sources,
        affected=sorted(affected),
        submission=str(body.submission_id) if body.submission_id else None,
        journey=graph,
        changes=delta,
    )
    return {**commit(db, p, "review", payload), **payload}


@router.post("/agreements/snapshot")
def snapshot_agreements(p: Project, db: DB):
    """Freeze mutually approved items without promoting the entire document to Approved."""
    a = latest(db, p)
    v = version(db, p, p["current_version_number"])
    positions = execute(scoped(db, "expectation_interpretations", p).eq("version_id", v["id"]))
    if not positions:
        raise HTTPException(409, "No new agreement for this version.")
    ids = [i["id"] for i in positions]
    settled = execute(
        scoped(db, "alignment_conflicts", p).in_("interpretation_id", ids).eq("status", "Agreed")
    )
    if len(settled) != len(positions):
        raise HTTPException(409, "Both parties must approve each proposed decision.")
    payload = dict(
        analysis=a,
        label="Mutually accepted decisions",
        base=p["latest_analysis_id"],
        sources=v["context"]["sources"],
        journey=v["context"]["journey"],
        changes=[],
        affected=[],
        freeze=True,
    )
    review = commit(db, p, "review", payload)
    return commit(db, p, "apply", review)


@router.get("/reviews/{rid}")
def read_review(rid: UUID, p: Project, db: DB):
    return one(scoped(db, "analysis_reviews", p).eq("id", str(rid)))


@router.post("/reviews/{rid}/apply")
def apply_review(rid: UUID, p: Project, db: DB):
    return commit(db, p, "apply", dict(review_id=str(rid)))


@router.get("/versions")
def history(p: Project, db: DB, offset: int = Query(0, ge=0), limit: int = Query(25, ge=1, le=100)):
    return execute(
        db.table("project_versions")
        .select("id,version_number,label,approval_status,created_at,metrics_snapshot")
        .eq("project_id", p["id"])
        .order("version_number", desc=True)
        .range(offset, offset + limit - 1)
    )


@router.get("/versions/{number}")
def get_version(number: int, p: Project, db: DB):
    return version(db, p, number)


@router.get("/analyses/{number}")
def analysis(number: int, p: Project, db: DB):
    return one(scoped(db, "ai_analyses", p).eq("version_number", number))["raw_snapshot"]


@router.get("/compare")
def compare(before: int, after: int, p: Project, db: DB):
    return comparison(version(db, p, before), version(db, p, after))


@router.post("/play")
def play(
    p: Project,
    db: DB,
    settings: Config,
    mode: Literal["requirements", "gemini"] = "requirements",
    choices: dict[str, str] | None = None,
    number: int | None = None,
):
    graph = journey(
        analysis(number, p, db) if number else latest(db, p), settings if mode == "gemini" else None, choices
    )
    return {**graph, "version": number or p["current_version_number"]}


@router.put("/resources")
def resource(body: Resource, p: Project, db: DB):
    return commit(db, p, "resource", body.model_dump(mode="json"))


@router.patch("/deliverables/{did}")
def deliverable(did: UUID, done: bool, p: Project, db: DB):
    return commit(db, p, "deliverable", dict(id=str(did), done=done))


@router.put("/brief")
def brief(body: Brief, p: Project, db: DB):
    # Preserve earlier owner edits when a screen submits only its visible fields.
    edits = {**(p["brief_edits"] or {}), **body.model_dump(exclude_unset=True)}
    return commit(db, p, "brief", edits)


@router.get("/activity")
def activity(p: Project, db: DB):
    return execute(scoped(db, "activity_history", p).order("created_at", desc=True).limit(100))


def readiness(metrics, resources, deliverables, positions, conflicts):
    required = [x for x in resources if x["is_required"]]

    def fraction(items, key):
        return round(100 * sum(bool(x[key]) for x in items) / len(items)) if items else None

    missing = [x["name"] for x in required if not x["is_received"]]
    agreed = {c["interpretation_id"] for c in conflicts if c["status"] == "Agreed"}
    open_items = [i["decision"] for i in positions if i["id"] not in agreed]
    ready = bool(
        metrics["ready_for_development"]
        and not metrics["contradictory"]
        and not metrics["blocking"]
        and not missing
        and not open_items
    )
    return dict(
        analysis=metrics,
        ready=ready,
        pending_resources=missing,
        unsettled_decisions=open_items,
        mutual_alignment=round(100 * len(agreed) / len(positions)) if positions else None,
        resource_readiness=fraction(required, "is_received"),
        progress=fraction(deliverables, "is_completed"),
        formula="Received / required, completed / deliverables, agreed / requested decisions. Empty sets have no score.",
    )


@router.get("/export")
def export(p: Project, db: DB):
    a = latest(db, p)
    v = version(db, p, p["current_version_number"])
    resources = execute(scoped(db, "project_resources", p))
    tasks = execute(
        scoped(db, "deliverables", p).eq("analysis_id", p["latest_analysis_id"]).order("display_order")
    )
    positions = execute(scoped(db, "expectation_interpretations", p).eq("version_id", v["id"]))
    conflicts = (
        execute(scoped(db, "alignment_conflicts", p).in_("interpretation_id", [i["id"] for i in positions]))
        if positions
        else []
    )
    agreements = []
    current = {i["decision"] for i in positions}
    for decision in v["context"].get("obligations", []):
        if decision in current:
            continue
        carried = v["context"].get("agreements", {}).get(decision)
        positions.append(dict(decision=decision, id=decision))
        if carried:
            agreements.append(dict(decision=decision, **carried))
            conflicts.append(dict(status="Agreed", interpretation_id=decision, carried=True))
    for c in conflicts:
        if c["status"] == "Agreed" and not c.get("carried"):
            proposal = one(
                scoped(db, "proposed_resolutions", p)
                .eq("conflict_id", c["id"])
                .order("revision_number", desc=True)
                .limit(1)
            )
            if proposal["is_mutually_approved"]:
                agreements.append(
                    dict(
                        decision=c["requirement_canonical_id"],
                        text=proposal["proposal_text"],
                        revision=proposal["revision_number"],
                    )
                )
    scores = readiness(a["metrics"], resources, tasks, positions, conflicts)
    visual = brief_design(db, p, scores)
    return dict(
        **visual,
        version=v["version_number"],
        brief=a["brief"],
        freelancer_edits=p["brief_edits"],
        suggested_acceptance=(p["brief_edits"] or {}).get("acceptance", []),
        traceability=[
            dict(
                requirement=f["id"],
                status=f["status"],
                evidence=f["evidence"],
                dependencies=f["dependencies"],
                questions=[q["id"] for q in a["questions"] if q["requirement"] == f["id"]],
                answers=[s["answer_id"] for s in v["context"].get("sources", [])
                         if s.get("requirement") == f["id"] and s.get("answer_id")],
                answer_sources=[{k: s.get(k) for k in ("question", "answer_id", "submission_id",
                                                       "answer_start", "end", "language")}
                                for s in v["context"].get("sources", [])
                                if s.get("requirement") == f["id"] and s.get("answer_id")],
                agreed_revisions=[g["revision"] for g in agreements if g["decision"] == f["id"]],
                deliverable_title=f["title"] if f["status"] == "Confirmed"
                    and f["title"] in a["deliverables"] else None,
            )
            for f in a["requirements"]
        ],
        confirmed=a["explicit_facts"],
        excluded=a["exclusions"],
        pending=a["unresolved_decisions"],
        resources=resources,
        deliverables=tasks,
        approved_scope=agreements,
        questionnaires=execute(scoped(db, "questionnaires", p)),
        readiness=scores,
    )
