# BriefReady — API Contract

> The live backend now includes project workflows. See the [current integration contract](#current-integration-contract) below. The seven deployed migrations support account access and CRUD. Migration 8 is deployed as 20270101083116_project_workflows. Do not replay it.

## Implemented Endpoints

### `GET /health`
- **Status**: `IMPLEMENTED`
- **Response `200 OK`**:
  ```json
  {
    "status": "healthy",
    "application": "BriefReady"
  }
  ```

### `GET /api/v1/status`
- **Status**: `IMPLEMENTED`
- **Response `200 OK`**:
  ```json
  {
    "version": "v1",
    "status": "ready"
  }
  ```

### `GET /api/v1/auth/me`
- **Status**: `IMPLEMENTED` (Requires `Authorization: Bearer <supabase_jwt>`)
- **Verification**: Asymmetric `ES256`/`RS256`/`EdDSA` via Supabase JWKS (or optional `HS256`).
- **Response `200 OK`**: `{ "id": "<uuid>", "email": "...", "role": "authenticated", "profile_initialized": true }`

### `GET /api/v1/profile` & `PATCH /api/v1/profile`
- **Status**: `IMPLEMENTED` (Requires `Authorization: Bearer <supabase_jwt>`)
- `GET` returns (and idempotently initializes) the authenticated user's `freelancer_profiles` row.
- `PATCH` accepts `{ full_name?, business_name?, default_language? }` (`extra="forbid"`; rejects client-supplied `id`/`email` with `422`).

### `POST /api/v1/auth/guest`, `GET /api/v1/auth/guest`, `DELETE /api/v1/auth/guest`
- **Status**: `IMPLEMENTED` (`HttpOnly` cookie `briefready_guest` + CSRF double-submit cookie/header `X-CSRF-Token`)
- `POST` creates an opaque 256-bit guest session (SHA-256 digest stored server-side).
- `GET` validates active non-expired guest session (`401` if expired/revoked/missing).
- `DELETE` revokes session and clears cookies (`403` if cookie-authenticated without matching `X-CSRF-Token`).

### `GET /api/v1/db/ready`
- **Status**: `IMPLEMENTED` & **LIVE-VERIFIED** (`200 OK` against BriefReady Supabase project)
- **Response `200 OK`** (when Supabase is configured and reachable) or **`503 Service Unavailable`** (when `not_configured` or `unavailable`):
  ```json
  {
    "status": "ready",
    "configured": true,
    "reachable": true,
    "detail": "Connected to Supabase PostgreSQL."
  }
  ```

### `POST /api/v1/analysis`
- **Status**: `IMPLEMENTED` (stateless guest analysis; `Cache-Control: no-store`)
- **Query Parameter**: `mode=gemini|rules` (default: `gemini`)
  - `gemini`: Runs single-pass structured extraction via `google-genai` (`GEMINI_MODEL`, default `gemini-3.5-flash-lite`, `25s` timeout, bounded `attempts=2` retry on transient 5xx), followed by deterministic evidence verification, capability-based domain applicability rules (`discovery-2.0`), and dependency rules. Never silently falls back to `rules`.
  - `rules`: Explicitly labelled deterministic rules-only analysis (`mode="rules"`, `model` omitted). Never calls Google.
- **Request Body (`application/json`)**:
  ```json
  {
    "source": "We need a simple bakery website for our local shop.",
    "questionnaire_language": "en"
  }
  ```
  - `source`: non-empty string (`1..12000` chars, must contain at least one non-whitespace character `\S`).
  - `questionnaire_language` (optional, default `"en"`): `"en" | "te" | "hi" | "mr" | "kn"` (English, Telugu, Hindi, Marathi, Kannada). Localizes questionnaire labels, `Yes`/`No` options, and conditional `when.value` triggers.
- **Evidence Offset Convention**:
  - `start_offset` (inclusive) and `end_offset` (exclusive) are **0-based Unicode code-point indices** into `source` (compatible with JavaScript `Array.from(source)`), where `source[start_offset:end_offset] == quote`.
  - `Missing` requirements always have `evidence: []`.
- **Finding Classifications & Rich Fields (`discovery-2.0`)**:
  - `status` / `classification`: `"Confirmed" | "Excluded" | "Ambiguous" | "Contradictory" | "Missing" | "Optional" | "Requires client clarification"`.
  - `discovery_category`: `"confirmed_fact" | "essential_unresolved" | "contextually_relevant" | "conditional" | "optional_recommendation" | "explicit_exclusion" | "contradiction"`.
  - `fact_type`: `"explicit_fact" | "unresolved_decision" | "interpretation" | "recommendation" | "exclusion" | "conflict"`.
  - Each `Finding` also provides `reason`, `why_it_matters`, `consequences`, `suggested_clarification`, `dependencies` (backward-compatible with `explanation`, `impact`, `suggestion`, `related`).
- **Conditional & Grouped Questions**:
  - Dependent questions include `when: { "id": "<parent_question_id>", "value": "<trigger_option>" }`.
  - Parent questions always precede dependent questions.
  - Conditional-only dimensions (e.g., `q_payment` / `q_fulfilment` when `r_ordering` is open) are not added to `requirements` as immediate `Missing` gaps and are excluded from `questionnaire_coverage` denominators.
  - Each `Question` includes `language_code` (`"en" | "te" | "hi" | "mr" | "kn"`), `tier` (`"essential" | "recommended" | "conditional" | "optional"`), `group` (e.g. `"Project Scope & Goals"`, `"Features & Workflows"`, `"Ordering & Payments"`, `"Content & Design"`, `"Operations & Hosting"`, `"Budget, Timeline & Acceptance"`), `why_it_matters`, `allow_other`, and `allow_unsure`.
  - Backend `options` omit `"Other"` and `"Unsure"` because the frontend questionnaire UI appends them automatically.
- **Plain-Language Play My Project Workflow**:
  - `Analysis.workflow_steps`: ordered list of plain-language steps (`id`, `step_number`, `title`, `description`, `actor`, `status`: `"confirmed" | "blocked" | "conditional" | "optional"`, `requirement_id`, `question_id`, `next_steps`) designed for non-technical Play My Project playback and direct click-to-clarify on blocked steps.
- **Intelligent Deterministic Metrics**:
  - `metrics` includes `total`, `confirmed`, `missing`, `ambiguous`, `contradictory`, `optional`, `excluded`, `clarification_needed`, `blocking`, `clarity`, `completeness`, `questionnaire_coverage`, `scope_confidence`, `project_readiness`, `ready_for_development`, `readiness_reason`, and `metrics_breakdown` (`{ score, formula, explanation, improvement_suggestion }` per metric).
  - Optional recommendations (`Optional`) do not penalize `completeness` or `project_readiness`.
  - Any unresolved contradiction (`contradictory > 0`) caps `project_readiness <= 30` and sets `ready_for_development = false`.
- **Assumption Prevention Separation**:
  - Top-level `Analysis` includes `domain`, `domain_profile`, `explicit_facts`, `interpretations_and_recommendations`, `exploratory_suggestions`, `unresolved_decisions`, `exclusions`, `suppressed_irrelevant`, and `latency_ms`.
- **Configuration Requirements**:
  - `GEMINI_API_KEY` (required for `mode=gemini`; `mode=rules` works without credentials).
  - `GEMINI_MODEL` (default `gemini-3.5-flash-lite`).
- **Error Responses**:
  - `422 Unprocessable Entity`: Invalid/whitespace-only `source`, or `rules` mode input with no identifiable decisions.
  - `429 Too Many Requests`: Gemini quota or rate limit reached.
  - `502 Bad Gateway`: Gemini request failed or returned unverified/malformed output.
  - `503 Service Unavailable`: `GEMINI_API_KEY` is not configured on the server (`mode=gemini`).
  - `504 Gateway Timeout`: Gemini request timed out.
- **Known Limitations**:
  - This route remains stateless. Use project reviews for persistence.
  - `rules` mode does not perform AI translation or open-ended semantic extraction.
- **Sample `200 OK` Response (`mode=rules`, shortened)**:
  ```json
  {
    "source": "We need a simple bakery website for our local shop.",
    "language": "Latin (unverified)",
    "interpretation": "Bakery website",
    "requirements": [
      {
        "id": "r_project",
        "title": "Bakery website",
        "status": "Confirmed",
        "interpretation": "Bakery website",
        "explanation": "Explicitly requested or stated by the client.",
        "impact": "Defines the boundary of delivery.",
        "suggestion": "",
        "priority": "Normal",
        "blocking": false,
        "related": [],
        "evidence": [{ "start_offset": 17, "end_offset": 31, "quote": "bakery website" }]
      },
      {
        "id": "r_simplicity",
        "title": "Meaning of “simple”",
        "status": "Ambiguous",
        "interpretation": "The intended simplicity needs a measurable definition.",
        "explanation": "This wording has more than one possible interpretation.",
        "impact": "Design simplicity and a small build are different constraints.",
        "suggestion": "What should be simple about the site?",
        "priority": "Normal",
        "blocking": false,
        "related": [],
        "evidence": [{ "start_offset": 0, "end_offset": 50, "quote": "We need a simple bakery website for our local shop" }]
      }
    ],
    "questions": [
      {
        "id": "q_ordering",
        "requirement": "r_ordering",
        "label": "Should visitors place orders on the site?",
        "type": "radio",
        "options": ["Yes", "No"],
        "required": true,
        "priority": "High",
        "category": "Online ordering"
      },
      {
        "id": "q_payment",
        "requirement": "r_payment",
        "label": "How should customers pay for orders?",
        "type": "radio",
        "options": ["Online", "On collection", "On delivery", "Invoice later"],
        "required": false,
        "priority": "Normal",
        "category": "Payments",
        "when": { "id": "q_ordering", "value": "Yes" }
      }
    ],
    "metrics": {
      "total": 11,
      "confirmed": 1,
      "missing": 9,
      "ambiguous": 1,
      "contradictory": 0,
      "optional": 0,
      "excluded": 0,
      "blocking": 4,
      "clarity": 9,
      "questionnaire_coverage": 100
    },
    "clarity": 9,
    "brief": "Bakery website\n...",
    "deliverables": ["Bakery website"],
    "mode": "rules",
    "checklist_version": "discovery-1.0",
    "warnings": ["Rules only. No AI extraction or translation. Review applicability and wording."]
  }
  ```

---

## Stage 3C resolution behavior

The public schema is unchanged. A Contradictory finding carries at least two non-overlapping evidence spans, a required essential question and a development blocker. Confidence is capped at 35 and readiness at 30. Explicit revisions retain earlier evidence before the current decision and identify the revision in the explanation. Treat status as current and avoid interpreting every quote as agreed scope. See [sample responses](stage3c/README.md).

## Current integration contract

Use /api/v1 before every route below. P means /projects/{pid}. UUIDs identify clients, projects, reviews, questionnaires, links, submissions and alignment versions. Version retrieval uses a positive integer. Use JSON and no-store. Full validation shapes and parameters are served at /openapi.json and /docs. All examples use synthetic placeholders. Return codes are 200 unless marked.

**Access conventions**

- Account requires Authorization Bearer with the current Supabase access token. The caller never supplies the account ID.
- Guest requires credentials include and the briefready_guest cookie. On POST, PATCH, PUT or DELETE also echo the briefready_guest_csrf cookie in X-CSRF-Token. Save the token returned on creation. Never start a new session just because a network call failed.
- Project accepts Account or Guest. A bearer takes precedence. Omit the bearer when operating on a separate guest project. Use both only on the explicit transfer endpoint.
- Portal endpoints require only their own capability in the POST body. Strip the browser fragment immediately. Do not place tokens in paths, telemetry, query strings or application logs. Use a separate unauthenticated HTTP client.
- Errors share {"error":{"code":"HTTP_409","message":"..."}}. Invalid input returns 422 with VALIDATION_ERROR and field locations, or HTTP_422 for business validation. A 401 means missing or invalid credentials, 403 origin or CSRF, 404 missing or inaccessible, 409 stale state or conflict, 410 closed capability, 413 body too large, 429 quota, 502 upstream rejection, 503 service/configuration/migration unavailable and 504 AI timeout. Reload the record after 409. Keep edits and the prior accepted version when AI calls fail.

### Authentication additions

|Method and route|Access and example|Result|
|---|---|---|
|POST /auth/google/start|Browser Origin matching APP_ORIGIN, include credentials, no body|{url}, ten-minute HttpOnly PKCE cookie|
|POST /auth/google/callback|Same origin rules and cookie, {"code":"…"} or {"error":"access_denied"}|{access_token,refresh_token} for Supabase setSession. String error cancelled, invalid_flow, exchange_rejected (400), identity_rejected (401) or authentication_unavailable (502)|
|POST /auth/guest/transfer|Account plus Guest, {"project_id":"uuid","confirm":true}|{project_id,status:"transferred"}. False returns 400. Clears guest cookies, revokes pending links and keeps project ID.|

For signUp, signInWithPassword, resetPasswordForEmail, password update, refresh and logout see [authentication integration](authentication-integration.md) and [Google PKCE](google-oauth.md). Use localhost consistently.

### Clients and projects

Client fields are name (required on create), company, email, phone, notes and archived. Client rows include id, freelancer_id, timestamps and archived_at. Project rows include id, name, description, original_request, status, client_id, either freelancer_id or guest_session_id, questionnaire_status, client_response_status, current_version_number, latest_analysis_id and readiness_metrics. Page responses contain items, offset, limit and total. Default offset 0, limit 25, maximum 100.

|Method and route|Access and example|Result|
|---|---|---|
|POST /clients|Account, {"name":"Studio","email":"client@example.org"}|201 client row|
|GET /clients|Account, ?search=Studio&archived=false&offset=0&limit=25|Client page by name|
|GET /clients/{cid}|Account|Client row|
|PATCH /clients/{cid}|Account, {"archived":true} or false to restore, or other client fields|Client row|
|POST /clients/{cid}/projects|Account, {"name":"Shop","original_request":"We need a bakery website.","description":""}|201 project row|
|GET /clients/{cid}/projects or GET /projects|Account, ?status=Active&search=Shop&limit=10|Project page, optional cid query on global list|
|GET P|Project|Project row|
|PATCH P|Account, {"status":"Completed"} or name, description, client_id|Project row. Archived archives, Active restores or reopens. Restore before workflow writes.|
|POST /guest/project|Guest, same body as project creation|201 temporary project. Call only when saving for sharing or transfer.|
|GET /guest/project|Guest|Current temporary project or 404|
|GET /dashboard|Account|clients, projects, completed, attention, pending, responses, mean_readiness, progress_percent, missing_resources, recent and activity|
|GET /notifications|Account, ?offset=0&limit=25|Page of id, project_id, event_type, title, message, metadata, is_read and timestamps|
|PATCH /notifications/{nid}|Account, no body|Updated row with is_read true|
|GET P/activity|Project|Newest 100 activity rows including actor_role, event_type, description, metadata and created_at|

### Review and versions

All routes in this table use Project access. Poll responses or notifications every 20–30 seconds while visible. When a response arrives, show the immutable questions and actual answers before starting Review Updated Details. A review automatically runs analysis and produces a preview. Only Apply saves the version. No background token or API key is needed in the browser.

|Method and route|Example input|Result|
|---|---|---|
|POST P/reviews|{} for original, {"submission_id":"uuid","label":"Clarifications"} or {"clarification":"Add a menu.","label":"Scope change","mode":"gemini"}|201 {review_id,analysis,base,submission,label,sources,journey,changes,affected}. Explicit rules mode is available. Combined source maximum 12000 code points.|
|GET P/reviews/{rid}|No body|Staged row including payload, base_analysis, submission_id and created_at. Stale previews expire or are removed on apply.|
|POST P/reviews/{rid}/apply|No body|Version row, repeat returns the same version. Concurrent stale saves fail.|
|GET P/versions|?offset=0&limit=25|Array of id, version_number, label, approval_status, created_at and metrics_snapshot|
|GET P/versions/{number}|Example /versions/1|Version including previous_version_id, source_text, brief_snapshot, requirements_snapshot, deliverables_snapshot, metrics_snapshot, context (journey, evidence source offsets, resources, edits, approval references)|
|GET P/analyses/{number}|Example /analyses/1|Full Analysis using the existing stateless response shape|
|GET P/compare|?before=1&after=2|changes with id, kind, before, after, impact, resolved and contradiction, requires_review, metric deltas, deliverables and responsibility snapshots|
|POST P/play|?mode=requirements&number=1 with {"r_ordering":"Yes"} or {}. mode=gemini requests an AI plan.|actors, journeys, entry, nodes, edges, dependencies, excluded and projection. Nodes carry id, actor, action, response, requirement, kind and pause where applicable. Stop on pause. Render choices as speculative.|
|PUT P/brief|{"summary":"Draft","acceptance":["Menu visible"],"constraints":[],"client_responsibilities":[],"freelancer_responsibilities":[]}|Replaced editable fields, kept separate from generated facts|
|PUT P/resources|{"name":"Logo","owner_role":"client","is_required":true,"is_received":false,"notes":""}. Include id to update.|Resource row. owner_role can also be freelancer.|
|PATCH P/deliverables/{did}|?done=true|Current deliverable row|
|GET P/export|No body|version, brief, freelancer_edits, confirmed, excluded, pending, resources, deliverables, approved_scope, questionnaires and readiness. Use readiness.ready for the combined gate.|

### Questionnaire authoring and delivery

Q means P/questionnaires/{qid}. Use a canonical English draft. Question includes id, requirement, label, type, options as strings, required, priority, category and optional tier, group, why_it_matters, allow_other, allow_unsure, language_code and when. Order the parent before a child. Keep canonical IDs and option values when editing wording. Localize only the projection. Store UI answers by question ID, never translated label. A fresh publish creates a separate link. Revoke earlier links explicitly if required.

|Method and route|Access and example|Result|
|---|---|---|
|POST P/questionnaires|Project, {"title":"Scope"} generates from latest applied analysis. Optional questions array.|Questionnaire row with id, title, analysis_id, draft, current_revision_number, status and updated_at|
|GET P/questionnaires|Project|Array of questionnaire rows|
|GET Q|Project|Row plus revisions (immutable snapshots) and links (status and expiry, no token)|
|PUT Q|Project, {"title":"Scope","updated_at":"timestamp","questions":[…]}|Replaced draft. Supply the complete reordered array with additions and deletions.|
|POST Q/translate|Project, ?language=te|Localized presentation. en, te, hi, mr and kn. Does not rerun discovery.|
|POST Q/publish|Project, {"updated_at":"timestamp","hours":72}|201 {link,url,local_only,compose:{whatsapp,gmail,email}}. hours 1–720, capped by guest deadline. The raw URL is shown once. Compose does not send.|
|DELETE P/links/{link_id}|Project|{status:"Revoked"}|
|POST /portal/open|Portal, {"token":"…","language":"hi"}|{revision_id,title,language,labels,questions}. Options are {value,label}. Branch on when.id and when.value.|
|POST /portal/submit|Portal, {"token":"…","revision_id":"uuid","language":"hi","answers":[{"question_canonical_id":"q_ordering","selected_option_values":["Yes"],"custom_answer_text":""}]}|201 {receipt_id,status:"submitted"}|
|GET P/responses|Project|Submission rows including id, revision_id, submitted_at, answer_language and review_status|
|GET P/responses/{sid}|Project|Submission plus snapshot and answers, including original custom text and language|

Use one value for radio/select and distinct values for checkbox. Use __other__ with custom text, or __unsure__ alone when allowed. For text, long, number and date send custom_answer_text and an empty selection. Dates use YYYY-MM-DD, numbers use a decimal point. Omit hidden answers. A closed link returns 410. The browser must implement /questionnaire#token=… on APP_ORIGIN. Localhost links work on only the development device.

### Two-sided decisions

Each command includes version (UUID), decision (canonical requirement ID), action, optional text and revision. Example {"version":"uuid","decision":"r_ordering","action":"interpret","text":"Pickup only"}. Once both sides submit, use explain for an advisory AI comparison, propose with the current revision (0 initially), then accept or reject with the displayed revision. Any replacement proposal needs fresh votes. A read returns waiting and submitted until both sides answer, then comparison, freelancer, client, revision, proposal, freelancer_accepted, client_accepted and state (review, pending, agreed or rejected). Never infer agreement from matching wording.

|Method and route|Access and example|Result|
|---|---|---|
|POST P/alignment/invite|Account, no body|{version,expires_at,local_only}. SMTP delivers a separate 48-hour /alignment#token=… link only to the client contact.|
|POST /portal/alignment/open|Client capability, {"token":"…"}|{version,decisions:[{id,title}]}|
|POST /portal/alignment|Client capability, command plus token|Decision response, optional advisory|
|POST P/alignment|Account, command|Decision response, optional advisory|
|GET P/approvals|Project|{history,proposals} revision-specific approval audit|
|POST P/agreements/snapshot|Project, no body|New version with context.agreements referencing actual mutual consent. The entire project is never implicitly approved.|

Use POST /analysis for immediate, account-free work. New persistence operations depend on the pending project_workflows migration. See [testing guide](backend-testing-guide.md) for verification boundaries.

## Stage 5A · 2027-01-01

Guest initialization uses POST /api/v1/auth/guest when the CSRF cookie is absent. GET /api/v1/guest/project?optional=true returns JSON null for an active guest without a project. The original GET contract still returns 404 for a missing record.

POST /api/v1/guest/questionnaires/translate?language=te accepts the canonical English draft with a guest cookie and CSRF header. The response uses the same display structure as the saved draft translation route. Option objects carry separate value and label fields. Only values participate in branching or submission.

Questionnaire publish accepts an optional language (en, te, hi, mr, kn). A non-English default travels as &lang=te in the token fragment. The client scrubs the fragment and POSTs the token and display language to /api/v1/portal/open. The server still validates the revision and answers on submission. No SQL change is required for this preference.


## Stage 6A · 2027-01-01

Additive fields only. Localized analysis questions expose canonical_options and canonical_when. Continue publishing English drafts. Portal and draft projections expose translation_status (source or machine_translated_unverified). Keep existing answers on translation failure. Play nodes include question_id, blocked_by and actor_is_suggested on main steps. Follow entry and edges, never auto-apply hypothetical choices. Revealed alignment results add review with wording_matches, position evidence, suggested_resolution and requires_consent. Waiting responses stay blind. Export adds suggested_acceptance and traceability. Only approved_scope records mutual agreement. See [integration details](stage-6a-verification.md).


## Stage 7A · Design Alignment Studio · 2027-01-01

See [Studio endpoints and versioned schemas](design-alignment-api-contract.md) and [Stage 7C integration](design-alignment-frontend-handoff.md). New account-only POST /api/v1/projects and POST /api/v1/questionnaires/translate avoid guest-only routing. GET /guest/project?optional=true returns null for absent or expired guests. Project ownership still requires an actual account or active session. /play adds version. Export adds answer_sources, design, approved_visual_direction and readiness.visual_status. Dashboard adds visual_pending and recent visual_status. Studio fields are absent before migration. PUT /brief keeps omitted edit fields.
