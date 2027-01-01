"""Repository abstractions enforcing explicit ownership, immutability, and TTL rules."""
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

from app.core.config import Settings
from app.core.security import generate_opaque_token, hash_token
from app.database.client import ConflictError, OwnershipError, SupabaseGateway
from app.schemas.analysis import Analysis


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _parse_iso(ts: str) -> datetime:
    parsed = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed


class GuestSessionRepository:
    """Manages ephemeral guest sessions with configurable TTL (default 72h)."""

    def __init__(self, db: SupabaseGateway, settings: Settings):
        self._db = db
        self._ttl_hours = settings.guest_ttl_hours

    def create_session(self) -> tuple[dict[str, Any], str]:
        raw_token = generate_opaque_token()
        digest = hash_token(raw_token)
        expires_at = (_utcnow() + timedelta(hours=self._ttl_hours)).isoformat()
        res = (
            self._db.table("guest_sessions")
            .insert({"token_digest": digest, "status": "active", "expires_at": expires_at})
            .execute()
        )
        return res.data[0], raw_token

    def validate_session(self, raw_token: str) -> dict[str, Any]:
        digest = hash_token(raw_token)
        res = self._db.table("guest_sessions").select("*").eq("token_digest", digest).limit(1).execute()
        if not res.data:
            raise OwnershipError("Invalid guest session token.")
        session = res.data[0]
        if session["status"] != "active":
            raise ConflictError(f"Guest session is {session['status']}.")
        if _parse_iso(session["expires_at"]) <= _utcnow():
            self._db.table("guest_sessions").update({"status": "expired"}).eq("id", session["id"]).execute()
            raise ConflictError("Guest session has expired.")
        return session

    def cleanup_expired(self) -> int:
        res = self._db.rpc("cleanup_expired_guest_sessions", {}).execute()
        return int(res.data or 0)


class ProjectRepository:
    """Enforces strict freelancer or guest ownership on projects."""

    def __init__(self, db: SupabaseGateway):
        self._db = db

    def create_freelancer_project(
        self,
        freelancer_id: str,
        client_id: str,
        name: str,
        original_request: str,
        description: str = "",
    ) -> dict[str, Any]:
        # Verify client belongs to authenticated freelancer
        c_res = self._db.table("clients").select("id, freelancer_id").eq("id", client_id).limit(1).execute()
        if not c_res.data or c_res.data[0]["freelancer_id"] != freelancer_id:
            raise OwnershipError("Client does not belong to the authenticated freelancer.")

        res = (
            self._db.table("projects")
            .insert(
                {
                    "freelancer_id": freelancer_id,
                    "client_id": client_id,
                    "name": name,
                    "description": description,
                    "original_request": original_request,
                    "status": "Active",
                }
            )
            .execute()
        )
        return res.data[0]

    def get_for_freelancer(self, project_id: str, freelancer_id: str) -> dict[str, Any]:
        res = self._db.table("projects").select("*").eq("id", project_id).limit(1).execute()
        if not res.data:
            raise OwnershipError("Project not found.")
        project = res.data[0]
        if project.get("freelancer_id") != freelancer_id:
            raise OwnershipError("Access denied: project belongs to another owner.")
        return project

    def get_for_guest(self, project_id: str, guest_session_id: str) -> dict[str, Any]:
        res = self._db.table("projects").select("*").eq("id", project_id).limit(1).execute()
        if not res.data:
            raise OwnershipError("Project not found.")
        project = res.data[0]
        if project.get("guest_session_id") != guest_session_id:
            raise OwnershipError("Access denied: project belongs to another guest session.")
        return project

    def transition_status(self, project_id: str, freelancer_id: str, target_status: str) -> dict[str, Any]:
        self.get_for_freelancer(project_id, freelancer_id)
        patch: dict[str, Any] = {"status": target_status}
        now = _utcnow().isoformat()
        if target_status == "Archived":
            patch["archived_at"] = now
        elif target_status == "Completed":
            patch["completed_at"] = now
        elif target_status == "Active":
            patch["archived_at"] = None
        res = self._db.table("projects").update(patch).eq("id", project_id).execute()
        return res.data[0]


class AnalysisRepository:
    """Stores immutable historical AI analyses, requirements, evidence, and deliverables."""

    def __init__(self, db: SupabaseGateway):
        self._db = db

    def save_analysis(self, project_id: str, analysis: Analysis, version_number: int) -> dict[str, Any]:
        req_row = (
            self._db.table("client_requests")
            .insert(
                {
                    "project_id": project_id,
                    "source_text": analysis.source,
                    "detected_language": analysis.language,
                    "source_type": "initial" if version_number == 1 else "clarification",
                }
            )
            .execute()
            .data[0]
        )

        analysis_payload = {
            "project_id": project_id,
            "client_request_id": req_row["id"],
            "version_number": version_number,
            "mode": analysis.mode,
            "model_name": analysis.model,
            "checklist_version": analysis.checklist_version,
            "language": analysis.language,
            "interpretation": analysis.interpretation,
            "domain": analysis.domain,
            "domain_profile": analysis.domain_profile,
            "brief": analysis.brief,
            "deliverables_summary": analysis.deliverables,
            "explicit_facts": analysis.explicit_facts,
            "interpretations_and_recommendations": analysis.interpretations_and_recommendations,
            "exploratory_suggestions": analysis.exploratory_suggestions,
            "unresolved_decisions": analysis.unresolved_decisions,
            "exclusions": analysis.exclusions,
            "suppressed_irrelevant": analysis.suppressed_irrelevant,
            "workflow_steps": [w.model_dump() for w in analysis.workflow_steps],
            "metrics": analysis.metrics.model_dump(exclude={"metrics_breakdown"}),
            "metric_explanations": {
                k: v.model_dump() for k, v in analysis.metrics.metrics_breakdown.items()
            },
            "questionnaire_coverage": analysis.metrics.questionnaire_coverage,
            "raw_snapshot": analysis.model_dump(),
            "warnings": analysis.warnings,
            "latency_ms": analysis.latency_ms,
        }
        saved_analysis = self._db.table("ai_analyses").insert(analysis_payload).execute().data[0]

        for idx, f in enumerate(analysis.requirements):
            req_record = (
                self._db.table("requirements")
                .insert(
                    {
                        "analysis_id": saved_analysis["id"],
                        "project_id": project_id,
                        "canonical_id": f.id,
                        "title": f.title,
                        "status": f.status,
                        "discovery_category": f.discovery_category,
                        "fact_type": f.fact_type,
                        "interpretation": f.interpretation,
                        "reason": f.reason,
                        "why_it_matters": f.why_it_matters,
                        "consequences": f.consequences,
                        "suggested_clarification": f.suggested_clarification,
                        "priority": f.priority,
                        "blocking": f.blocking,
                        "dependencies": f.dependencies,
                        "display_order": idx,
                    }
                )
                .execute()
                .data[0]
            )
            if f.evidence:
                self._db.table("requirement_evidence").insert(
                    [
                        {
                            "requirement_id": req_record["id"],
                            "quote": sp.quote,
                            "start_offset": sp.start_offset,
                            "end_offset": sp.end_offset,
                            "evidence_source": "initial_request",
                        }
                        for sp in f.evidence
                    ]
                ).execute()

        if analysis.deliverables:
            self._db.table("deliverables").insert(
                [
                    {
                        "project_id": project_id,
                        "analysis_id": saved_analysis["id"],
                        "label": label,
                        "display_order": i,
                    }
                    for i, label in enumerate(analysis.deliverables)
                ]
            ).execute()

        self._db.table("projects").update(
            {
                "latest_analysis_id": saved_analysis["id"],
                "readiness_metrics": analysis.metrics.model_dump(exclude={"metrics_breakdown"}),
            }
        ).eq("id", project_id).execute()

        return saved_analysis


class QuestionnaireRepository:
    """Manages draft questionnaires, immutable published revisions, share links, and atomic submissions."""

    def __init__(self, db: SupabaseGateway):
        self._db = db

    def publish_revision(
        self,
        questionnaire_id: str,
        project_id: str,
        freelancer_id: str | None = None,
        guest_session_id: str | None = None,
        ttl_hours: int = 72,
        guest_expires_at: str | None = None,
    ) -> tuple[dict[str, Any], dict[str, Any], str]:
        q_res = self._db.table("questionnaires").select("*").eq("id", questionnaire_id).limit(1).execute()
        if not q_res.data or q_res.data[0]["project_id"] != project_id:
            raise OwnershipError("Questionnaire does not belong to the specified project.")
        q_row = q_res.data[0]
        next_rev = int(q_row.get("current_revision_number", 0)) + 1

        questions = (
            self._db.table("questionnaire_questions")
            .select("*")
            .eq("questionnaire_id", questionnaire_id)
            .order("display_order")
            .execute()
            .data
        )
        rev_row = (
            self._db.table("questionnaire_revisions")
            .insert(
                {
                    "questionnaire_id": questionnaire_id,
                    "revision_number": next_rev,
                    "snapshot": {"questions": questions},
                    "published_by_freelancer_id": freelancer_id,
                }
            )
            .execute()
            .data[0]
        )

        self._db.table("questionnaires").update(
            {"status": "Published", "current_revision_number": next_rev}
        ).eq("id", questionnaire_id).execute()

        raw_token = generate_opaque_token()
        digest = hash_token(raw_token)
        link_expiry = _utcnow() + timedelta(hours=ttl_hours)
        if guest_session_id and not guest_expires_at:
            g_res = (
                self._db.table("guest_sessions")
                .select("status, expires_at")
                .eq("id", guest_session_id)
                .limit(1)
                .execute()
            )
            if g_res.data:
                if g_res.data[0].get("status") != "active":
                    raise ConflictError("Guest session is not active.")
                guest_expires_at = g_res.data[0].get("expires_at")
        if guest_expires_at:
            guest_dt = _parse_iso(guest_expires_at)
            # Ensure guest-accessible questionnaires cannot outlive their guest session
            if guest_dt < link_expiry:
                link_expiry = guest_dt

        link_row = (
            self._db.table("questionnaire_share_links")
            .insert(
                {
                    "questionnaire_id": questionnaire_id,
                    "revision_id": rev_row["id"],
                    "project_id": project_id,
                    "guest_session_id": guest_session_id,
                    "token_digest": digest,
                    "status": "Pending",
                    "expires_at": link_expiry.isoformat(),
                }
            )
            .execute()
            .data[0]
        )
        return rev_row, link_row, raw_token

    def revoke_link(self, link_id: str, project_id: str) -> dict[str, Any]:
        res = self._db.table("questionnaire_share_links").select("*").eq("id", link_id).limit(1).execute()
        if not res.data or res.data[0]["project_id"] != project_id:
            raise OwnershipError("Share link does not belong to this project.")
        updated = (
            self._db.table("questionnaire_share_links")
            .update({"status": "Revoked", "revoked_at": _utcnow().isoformat()})
            .eq("id", link_id)
            .execute()
        )
        return updated.data[0]

    def submit_by_token(
        self,
        raw_token: str,
        answer_language: str,
        answers: list[dict[str, Any]],
    ) -> str:
        digest = hash_token(raw_token)
        link_res = (
            self._db.table("questionnaire_share_links")
            .select("*")
            .eq("token_digest", digest)
            .limit(1)
            .execute()
        )
        if not link_res.data:
            raise OwnershipError("Invalid share link.")
        link = link_res.data[0]
        if link["status"] == "Revoked" or link.get("revoked_at"):
            raise ConflictError("Share link has been revoked.")
        if link["status"] == "Expired" or _parse_iso(link["expires_at"]) <= _utcnow():
            raise ConflictError("Share link has expired.")
        if link["status"] != "Pending":
            raise ConflictError("Duplicate submission rejected: questionnaire already submitted.")

        rev_res = (
            self._db.table("questionnaire_revisions")
            .select("snapshot")
            .eq("id", link["revision_id"])
            .limit(1)
            .execute()
        )
        snapshot = rev_res.data[0]["snapshot"] if rev_res.data else []
        q_list = snapshot.get("questions", []) if isinstance(snapshot, dict) else snapshot
        valid_q_ids = {
            q.get("canonical_id") or q.get("id")
            for q in q_list
            if isinstance(q, dict) and (q.get("canonical_id") or q.get("id"))
        }
        if not answers:
            raise ConflictError("At least one answer is required.")
        for ans in answers:
            qid = ans.get("question_canonical_id")
            if valid_q_ids and qid not in valid_q_ids:
                raise ConflictError(f"Invalid question reference: {qid}")
            opts = ans.get("selected_option_values") or []
            custom = str(ans.get("custom_answer_text") or "").strip()
            if not isinstance(opts, list) or (not opts and not custom):
                raise ConflictError(f"Answer for '{qid}' must include an option or custom text.")

        rpc_res = self._db.rpc(
            "submit_client_questionnaire",
            {
                "p_token_digest": digest,
                "p_answer_language": answer_language,
                "p_answers": answers,
            },
        ).execute()
        return str(rpc_res.data or uuid4())


class VersionAndAlignmentRepository:
    """Enforces version immutability and mutual expectation alignment approvals."""

    def __init__(self, db: SupabaseGateway):
        self._db = db

    def update_version_snapshot(self, version_id: str, project_id: str, patch: dict[str, Any]) -> dict[str, Any]:
        res = self._db.table("project_versions").select("*").eq("id", version_id).limit(1).execute()
        if not res.data or res.data[0]["project_id"] != project_id:
            raise OwnershipError("Project version not found.")
        if res.data[0]["approval_status"] == "Approved":
            raise ConflictError("Approved historical project versions are immutable.")
        updated = self._db.table("project_versions").update(patch).eq("id", version_id).execute()
        return updated.data[0]

    def update_proposal_text(self, resolution_id: str, project_id: str, proposal_text: str) -> dict[str, Any]:
        res = self._db.table("proposed_resolutions").select("*").eq("id", resolution_id).limit(1).execute()
        if not res.data or res.data[0]["project_id"] != project_id:
            raise OwnershipError("Proposed resolution not found.")
        current = res.data[0]
        next_rev = int(current.get("revision_number", 1)) + 1
        updated = (
            self._db.table("proposed_resolutions")
            .update(
                {
                    "proposal_text": proposal_text,
                    "revision_number": next_rev,
                    "freelancer_accepted": False,
                    "client_accepted": False,
                    "freelancer_accepted_at": None,
                    "client_accepted_at": None,
                }
            )
            .eq("id", resolution_id)
            .execute()
        )
        return updated.data[0]

    def record_acceptance(self, resolution_id: str, project_id: str, actor_role: str) -> dict[str, Any]:
        if actor_role not in {"freelancer", "client"}:
            raise ValueError("actor_role must be 'freelancer' or 'client'")
        res = self._db.table("proposed_resolutions").select("*").eq("id", resolution_id).limit(1).execute()
        if not res.data or res.data[0]["project_id"] != project_id:
            raise OwnershipError("Proposed resolution not found.")
        now = _utcnow().isoformat()
        patch = (
            {"freelancer_accepted": True, "freelancer_accepted_at": now}
            if actor_role == "freelancer"
            else {"client_accepted": True, "client_accepted_at": now}
        )
        updated = self._db.table("proposed_resolutions").update(patch).eq("id", resolution_id).execute().data[0]
        updated["is_mutually_approved"] = bool(
            updated.get("freelancer_accepted") and updated.get("client_accepted")
        )
        return updated
