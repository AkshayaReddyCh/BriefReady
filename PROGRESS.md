# BriefReady — Development Progress

## Stage 3B · 2027-01-01

The frontend branch now uses the Stage 3A stateless Gemini endpoint at the root route. The guest session keeps edits in memory. The development demo remains at /preview. VITE_API_BASE_URL defaults to http://127.0.0.1:8000. Credentials belong only on the backend.

TypeScript and production build passed. Vitest passed 11 tests and Chromium passed 27. Five live submissions returned HTTP 200. See docs/stage3b/README.md for actual responses, metrics and screenshots.

Next investigate the ordering contradiction in the backend. The summary recognized the conflict but the findings confirmed ordering with only one quote. The frontend preserves the response. Secure links, approvals and persistent history still need APIs. Playback illustrates requirements only.


## Current Development Phase

- **Phase**: Backend Stage 3C — Classification reliability
- **Status**: Complete & Live-Verified (uncommitted on `backend` branch)

## Completed Tasks

- Stage 3C resolves grounded statements before discovery and serialization. [Incident analysis and live evidence](docs/stage3c/README.md) document remaining semantic limits.

- Audited and upgraded the requirement intelligence pipeline (`discovery-2.0`):
  - **Domain Profiles & Contextual Discovery** (`backend/app/knowledge_base/domains/discovery.v2.json`, `backend/app/intelligence/discovery.py`): Added 9 domain profiles (`bakery_website`, `portfolio_website`, `booking_website`, `healthcare_booking`, `food_delivery_marketplace`, `hr_enterprise`, `ecommerce_website`, `website`, `application`), canonical key alias normalization (`aliases`), and separation into essential unresolved decisions, contextually relevant questions, conditional requirements, optional recommendations, explicit exclusions, and suppressed irrelevant items (`suppressed_irrelevant`).
  - **Adaptive Dependency Reasoning & Contradiction Detection**: Improved sub-clause negation/uncertainty parsing (`_subclause_for`), expanded contradiction detection for ordering conflicts (`"order cakes online"` vs `"should not be able to place orders"`) and temporal impossibilities (`"launch before January 5"` vs `"finish until January 10"`), and preserved `payment_purpose` when payment is requested without ordering.
  - **Evidence Verification & Multilingual Grounding** (`backend/app/intelligence/verification/evidence.py`): Fixed Hinglish/Telugu/Hindi trailing negation detection across multi-word suffixes (`"payment online nahi chahiye"`).
  - **Rich Classification, Assumption Firewall & Grouped Questionnaire** (`backend/app/schemas/analysis.py`, `backend/app/services/analysis.py`, `backend/app/intelligence/extraction/provider.py`): Added `Requires client clarification`, `discovery_category`, `fact_type`, `why_it_matters`, `consequences`, `explicit_facts`, `interpretations_and_recommendations`, `unresolved_decisions`, `exclusions`, grouped questions (`group`, `why_it_matters`, `allow_other`, `allow_unsure`), and `latency_ms`.
  - **Deterministic Intelligent Metrics**: Added `completeness`, `scope_confidence`, `project_readiness`, `clarification_needed`, `ready_for_development`, and `readiness_reason` with contradiction caps (`ready_for_development=False`, `project_readiness <= 30` when unresolved contradictions exist) and fair exclusion of optional recommendations from core completeness penalties.
- **Automated Tests & Live Gemini Evaluation**:
  - `backend/tests/test_analysis.py` expanded to 23 tests (+ 2 health tests = **25 passed, 0 failed**).
  - Live `gemini-3.5-flash-lite` evaluation completed across all 10 scenarios and 3x3 uncached repeated consistency runs.

## Pending Tasks

- Phase 2: Supabase database schema & migrations (`supabase/migrations/`), authentication & 72h guest recovery, Client/Project CRUD, and Client Portal persistence.
- Frontend integration with `POST /api/v1/analysis` (in Vaishnavi's `frontend` workspace).

## Blocked Tasks

- None on Stage 3A backend intelligence. (Note: Free-tier Gemini API quota is 15 RPM for `gemini-3.5-flash-lite`; sequential calls should be paced accordingly.)

## Known Technical Issues

- `Gemini.extract` makes 2 sequential API calls (`draft` + `audit`) per analysis, so bursty concurrent traffic on the free-tier 15 RPM quota can trigger `429 RESOURCE_EXHAUSTED`.

## Current Architecture Decisions

- See `docs/decisions.md` and `docs/api-contract.md`.

## Latest Test Results

- Stage 3C passed 73 backend tests and five live Gemini checks. The original case returned one blocking conflict and 20% readiness on all three runs.

### Earlier Stage 3A.1 results

- **Stage 4A Database & Security Foundation**:
  - Created 5 versioned Supabase SQL migrations (`supabase/migrations/0001..0005`) covering 26 normalized tables, immutable questionnaire revisions & approved project versions, atomic `submit_client_questionnaire()` RPC, `cleanup_expired_guest_sessions()`, and full RLS policies.
  - Implemented `backend/app/core/security.py` (opaque SHA-256 token digests, Supabase JWT HS256/JWKS verification), `backend/app/database/client.py` (`SupabaseGateway`, `check_readiness()`), `backend/app/database/repositories.py` (ownership-enforcing repositories), and `GET /api/v1/db/ready`.
  - Updated `GUEST_TTL_HOURS=72` default in `config.py` and placeholders in `backend/.env.example`.
  - Created `docs/database-schema.md`, `docs/database-security.md`, and `docs/supabase-setup.md`.
- **Stage 4B Live Supabase Activation, Auth & Guest Sessions**:
  - Verified `backend/.env` credentials presence (without exposing values) and `.gitignore` protection (`.gitignore:2:.env`).
  - Verified live Supabase Auth health (`200 OK`) and JWKS (`200 OK`, asymmetric `ES256` `P-256`).
  - Hardened `0004_versions_alignment_resources_and_audit.sql` to `REVOKE EXECUTE` on `SECURITY DEFINER` RPCs from `PUBLIC`/`anon`/`authenticated` and `GRANT` only to `service_role`.
  - Upgraded `backend/app/core/security.py` to cache JWKS and enforce `exp`/`sub`, added constant-time CSRF verification.
  - Implemented `backend/app/api/v1/auth.py` (`GET /api/v1/auth/me`, `GET/PATCH /api/v1/profile`, `POST/GET/DELETE /api/v1/auth/guest` with `HttpOnly` cookie + CSRF) and created `docs/authentication-integration.md`.
- **Stage 5B Google OAuth, Branded Email & Verification**:
  - Live Google OAuth (`briefready-519510` → Supabase `kwhpgwhcccxbzmmmwsyn`) verified **`external.google: True`**, real sign-in, automatic `freelancer_profiles` creation (`1` row, zero duplicates), Dashboard rendering, and reload persistence.
  - Upgraded `backend/app/api/v1/alignment.py` with responsive chocolate-peach HTML + plain-text email template; created `docs/email-templates.md`, `docs/production-config.md`, and `docs/stage-5b-verification.md`.
  - Remaining blocker: Gmail App Password / `SMTP_*` credentials (for both backend alignment invites and Supabase Auth custom SMTP) require interactive Google re-authentication.
- Backend `uv run pytest -v`: **87 passed, 0 failed** (`tests/test_analysis.py`: 32, `tests/test_database.py`: 8 unit/mocked DB, `tests/test_resolution.py`: 45, `tests/test_health.py`: 2).
- **Stage 4B.2 Database Synchronization & Live Verification**:
  - Backed up original 5 migrations to `supabase/migrations_backup_pre_sync/` and synchronized the 6 timestamped deployed migrations (`20270101052310..20270101052447`) from `D:\Downloads\BriefReady-Supabase.zip` into `supabase/migrations/`.
  - Aligned `repositories.py` with deployed `submit_client_questionnaire` validation (snapshot array/object, `canonical_id`/`id`, non-empty answers, guest session expiry lookup) and added hourly `cleanup_expired_guest_sessions` lifespan scheduling in `main.py`.
  - Live HTTP verification (`http://127.0.0.1:8000`): `/health` (`200`), `/api/v1/db/ready` (`200 ready`), `/docs` (`200`), `/api/v1/auth/me` no token (`401`), `/api/v1/profile` bad token (`401`), full guest lifecycle `POST` (`200`, `HttpOnly`, `72.00h`) → `GET` (`200`) → `DELETE` no CSRF (`403`) → `DELETE` valid CSRF (`200 revoked`, DB verified & cleaned up), `cleanup_expired_guest_sessions` RPC (`0`), `/api/v1/analysis?mode=rules` (`200`, 19 reqs), `/api/v1/analysis?mode=gemini` (`200`, 19 reqs).
  - Note: Real browser-based two-account Supabase Auth signup/login isolation tests remain pending (email verification preserved; not disabled).
- Added 5-language questionnaire localization (`en`, `te`, `hi`, `mr`, `kn`) via `questionnaire_language` and plain-language `workflow_steps` for Play My Project.
- Live Gemini API (`gemini-3.5-flash-lite`, Stage 3A.1): **10/10 scenarios passed** (including 6 unfamiliar/non-software domains), **3/3 uncached S1 consistency runs 100% identical** (`19` requirements, `20` questions across all 3 runs), latency `1609ms`–`5295ms` (mean `~3092ms`, down from `~6112ms`).

## Next Recommended Development Task

- Review and commit Stage 3A backend intelligence on `backend`, then proceed to Supabase schema, Auth, and Project/Portal persistence (Phase 2).

## Handoff Notes for Next Agent

- Work in `D:\MEETANDHACK\BriefReady-Akshaya` on branch `backend`.
- Do not modify `D:\MEETANDHACK\BriefReady-Vaishnavi` from the backend workstream.

## Stage 4C authentication, 2027-01-01

Replaced the pending 20270101060000 SQL file with 20270101064941 from the connected project migration history. Verified the local SQL against the recorded statement. No deployment was run. The current API exposes both Google routes and guest transfer.

## Backend workflow integration, 1 January 2027

Client/project CRUD, guest workspace, staged reviews, drafts, secure submission, versioning, playback, alignment, resources and export routes implemented. Backend restarted on localhost:8000. All 110 tests passed with isolated PostgreSQL and live Gemini enabled. Live test users, guest trees and their associated records were removed. The seven prior migrations match live history. One SQL file awaits review. See [completion report](docs/backend-completion-report.md). Google, client SMTP, public browser routes and full live workflow validation remain pending.

<!-- Merged from frontend branch -->
- Read `docs/agent-handoff.md` and all required docs listed in `AGENTS.md` / `GEMINI.md` before starting work.
- Always run `git fetch origin` before starting work.
- Backend runs from `D:\MEETANDHACK\BriefReady-Akshaya` (`backend` branch).
- Frontend runs from `D:\MEETANDHACK\BriefReady-Vaishnavi` (`frontend` branch).


## Frontend review · 2026-12-31

On frontend, open http://localhost:5173/preview for the local demo. Overview summarizes scope and decisions. Requirements links evidence, Clarify manages questionnaires, Play My Project walks through possibilities, Brief collects exports and resources, and Activity covers alignment, responses and revisions. Metrics omit resource credit when no resources are required.

Typecheck and production build passed. Vitest passed 11 tests and Playwright passed 19 Chromium tests. Desktop and mobile captures are in docs/review. The root route checks health only. Authentication and sharing are local simulations. Playback uses topic rules. Next review the screens with the owner and confirm the live request and response schemas with the backend team.

## Stage 4C authentication, 2027-01-01

Live Sign In uses the shared Supabase client for email registration, login, recovery, session restoration and local logout. FastAPI handles the Google PKCE exchange and guest cookies. The preview stays separate. Chromium checked guest creation, cancellation and expired email links. Google was disabled in public Auth settings. Real email, Google and cross-account tests remain pending. Analysis is still tab-only and has no persisted project ID for transfer.

## Stage 5A · 2027-01-01

Guest and registered sharing now preserve display language. Questionnaire translations are separate from project data. The client portal validates visible branches and focuses the first missing answer. Guest Activity reads live project records. Fixed the account listener loop and asynchronous client/project form resets. Added readable staged changes and version comparisons. Corrected local migration 8 lock order without remote deployment.

Verification passed for 111 backend tests with PostgreSQL WASM and live AI enabled, standalone PostgreSQL checks, 16 Vitest cases, TypeScript, production build and 27 Playwright cases. Separate live Chrome sessions exercised five languages and two temporary accounts. Earlier translation integrity failures warrant continued monitoring. Email signup with an example-domain address was rejected. SMTP and Google OAuth remain unverified.


## Stage 6A · 2027-01-01

Backend intelligence and [Round 1 audit](docs/stage-6a-verification.md) updated. 123 tests passed with live Gemini and isolated PostgreSQL, plus standalone SQL checks. Full style lint remains open. Prior Stage 5B verified Google and SMTP transport. Inbox completion, judge access, guest recovery and full playback integration remain open.

## Stage 7A · 2027-01-01

[Backend verification](docs/stage-7a-verification.md) and [Stage 7C handoff](docs/design-alignment-frontend-handoff.md) cover account routing, visual preferences, versioned consent, dashboard, brief readiness and answer references. 143 tests passed with 4 warnings including live Gemini. Native PostgreSQL races and permissions passed locally. Hosted account tests used existing schema only. Migration approval, verified previews and frontend integration remain pending.

<!-- Merged from frontend branch -->
