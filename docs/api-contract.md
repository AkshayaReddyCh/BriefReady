# BriefReady — API Contract

> Stage 3B frontend update. The older planned analysis routes below are superseded for guests. POST /api/v1/analysis?mode=gemini accepts a JSON object with a source string of 1–12,000 Unicode code points. The Stage 3A backend schema in BriefReady-Akshaya/backend/app/schemas/analysis.py defines the stateless response. See [verified examples](stage3b/README.md). Evidence ends are exclusive.

> **Important**: Only `GET /health` is implemented in Phase 1. All `/api/v1/*` endpoints below are **PLANNED** and will be implemented in subsequent phases.

## Implemented Endpoints (Phase 1)

### `GET /health`
- **Status**: `IMPLEMENTED`
- **Response `200 OK`**:
  ```json
  {
    "status": "healthy",
    "application": "BriefReady"
  }
  ```

---

## Planned Endpoints (Phase 2+)

### Authentication (`/api/v1/auth`) — `PLANNED`
- `POST /api/v1/auth/guest` — Create time-limited guest session (`GUEST_TTL_HOURS`).
- `GET /api/v1/auth/me` — Verify JWT and return current user profile.

### Client Management (`/api/v1/clients`) — `PLANNED`
- `GET /api/v1/clients` — List clients for authenticated user.
- `POST /api/v1/clients` — Create client (`{ name, company, email, phone }`).

### Project Management (`/api/v1/projects`) — `PLANNED`
- `GET /api/v1/projects` — List projects.
- `POST /api/v1/projects` — Create project (`{ client_id, title, domain, raw_brief }`).
- `GET /api/v1/projects/{project_id}` — Get project detail & current spec.

### Requirement Analysis (`/api/v1/projects/{project_id}/analyze`) — `PLANNED`
- `POST /api/v1/projects/{project_id}/analyze` — Run extraction, classification, verification, normalisation, deterministic coverage, and assumption firewall.
- **Response**: `{ requirements[], assumptions[], coverage_report, version_id }`.

### Evidence Retrieval (`/api/v1/projects/{project_id}/evidence`) — `PLANNED`
- `GET /api/v1/projects/{project_id}/evidence` — Return source spans (`start_offset`, `end_offset`, `quote`, `requirement_id`).

### Questionnaire Generation & Sharing (`/api/v1/projects/{project_id}/questionnaire`) — `PLANNED`
- `POST /api/v1/projects/{project_id}/questionnaire/generate` — Generate adaptive branching questions.
- `POST /api/v1/projects/{project_id}/questionnaire/share` — Mint scoped portal token + WhatsApp/Gmail share payloads.

### Client Responses (`/api/v1/portal/{token}`) — `PLANNED`
- `GET /api/v1/portal/{token}` — Fetch public-safe questionnaire for client portal.
- `POST /api/v1/portal/{token}/responses` — Submit client answers.

### Response Review (`/api/v1/projects/{project_id}/responses`) — `PLANNED`
- `GET /api/v1/projects/{project_id}/responses` — List submitted client answers.
- `POST /api/v1/projects/{project_id}/responses/apply` — Apply answers to update requirements and create new version.

### Metrics (`/api/v1/projects/{project_id}/metrics`) — `PLANNED`
- `GET /api/v1/projects/{project_id}/metrics` — Return `{ readiness_score, coverage_pct, open_assumptions, ambiguity_count }`.

### Version History (`/api/v1/projects/{project_id}/versions`) — `PLANNED`
- `GET /api/v1/projects/{project_id}/versions` — List immutable snapshots.
- `GET /api/v1/projects/{project_id}/versions/{version_id}/diff` — Diff against prior version.

### Diagram Generation (`/api/v1/projects/{project_id}/diagrams`) — `PLANNED`
- `GET /api/v1/projects/{project_id}/diagrams` — Return React Flow compatible nodes/edges for Activity, Use-Case, and Dependency graphs.

### Expectation Alignment (`/api/v1/projects/{project_id}/alignment`) — `PLANNED`
- `GET /api/v1/projects/{project_id}/alignment` — Return two-sided agency vs. client alignment matrix and mismatch flags.

## Stage 5A · 2027-01-01

Guest initialization uses POST /api/v1/auth/guest when the CSRF cookie is absent. GET /api/v1/guest/project?optional=true returns JSON null for an active guest without a project. The original GET contract still returns 404 for a missing record.

POST /api/v1/guest/questionnaires/translate?language=te accepts the canonical English draft with a guest cookie and CSRF header. The response uses the same display structure as the saved draft translation route. Option objects carry separate value and label fields. Only values participate in branching or submission.

Questionnaire publish accepts an optional language (en, te, hi, mr, kn). A non-English default travels as &lang=te in the token fragment. The client scrubs the fragment and POSTs the token and display language to /api/v1/portal/open. The server still validates the revision and answers on submission. No SQL change is required for this preference.
