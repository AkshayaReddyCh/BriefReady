# BriefReady — Agent Handoff Document

## Stage 3B · 2027-01-01

The frontend branch now uses the Stage 3A stateless Gemini endpoint at the root route. The guest session keeps edits in memory. The development demo remains at /preview. VITE_API_BASE_URL defaults to http://127.0.0.1:8000. Credentials belong only on the backend.

TypeScript and production build passed. Vitest passed 11 tests and Chromium passed 27. Five live submissions returned HTTP 200. See docs/stage3b/README.md for actual responses, metrics and screenshots.

Next investigate the ordering contradiction in the backend. The summary recognized the conflict but the findings confirmed ordering with only one quote. The frontend preserves the response. Secure links, approvals and persistent history still need APIs. Playback illustrates requirements only.


## Latest Completed Work

- Stage 3C passed 73 backend tests and five live Gemini requests. See [the report](stage3c/README.md) for source offsets, response fixtures and limitations.

### Earlier work

- Completed **Stage 3A.1: AI Intelligence Quality & Consistency Correction** on `backend` in `D:\MEETANDHACK\BriefReady-Akshaya`:
  - Eliminated uncached run-to-run requirement/question count drift (`S1` 3x uncached runs now 100% identical: `19` requirements, `20` questions).
  - Fixed prepositional negation scope (`"should not be able to place orders through the website"` no longer marks `r_project` as `Excluded`).
  - Added personalized ambiguity dimensions (`simplicity`, `ambiguity_affordable`, `ambiguity_modern`, `ambiguity_fast`, `ambiguity_reference`, `ambiguity_quality`), `Question.tier` (`essential`, `recommended`, `conditional`, `optional`), `Metrics.metrics_breakdown`, capability-based generalization (verified on restaurant, tuition, real estate, photography, college, and non-software design), and single-pass Gemini extraction (`1.6s–5.3s` latency).
- Completed **Stage 4B.2: Database Synchronization & Live Backend Verification** on `backend` (`D:\MEETANDHACK\BriefReady-Akshaya`):
  - Backed up original 5 SQL files to `supabase/migrations_backup_pre_sync/` and synchronized the 6 timestamped deployed migrations (`20270101052310..20270101052447`) into `supabase/migrations/`.
  - Aligned `repositories.py` with deployed `submit_client_questionnaire` RPC rules and added hourly `cleanup_expired_guest_sessions` lifespan scheduling in `main.py`.
  - Backend running live on `http://127.0.0.1:8000` with `GET /api/v1/db/ready` returning `200 ready`, guest lifecycle (`72h` TTL, `HttpOnly`, CSRF `403`/revoke) verified live against Supabase, and `/api/v1/analysis?mode=gemini` verified live (`200`, 19 reqs).
  - Real browser-based two-account Supabase Auth email-verified login/isolation tests remain pending frontend wiring.
- Verified live `gemini-3.5-flash-lite` across all 10 scenarios and 3x3 uncached consistency runs.
- Updated `docs/api-contract.md`, `docs/feature-tracker.md`, and `PROGRESS.md`.

## Current Development Phase

- **Backend Stage 3C (Classification reliability)** — Complete, tested, and live-verified (uncommitted on `backend`).

## Outstanding Tasks

- Commit Stage 3A backend milestone on `backend` once approved.
- Phase 2: Supabase schema/migrations, auth & 72h guest recovery, Client/Project CRUD, and Client Portal APIs.

## Known Limitations

- Gemini uses one extraction pass with bounded retries. Quota and availability depend on the provider.
- `POST /api/v1/analysis` is stateless (`Cache-Control: no-store`); persistence and portal token minting are Phase 2+.

## Active Branches

- `main`: `5edd934` (`origin/main`).
- `backend` (`D:\MEETANDHACK\BriefReady-Akshaya`): `5edd934` + uncommitted Stage 3A AI engine & tests.
- `frontend` (`D:\MEETANDHACK\BriefReady-Vaishnavi`): `23cc407` + uncommitted frontend-first demo work (left untouched).

## Integration Requirements

- Frontend `analyse()` in `frontend/src/services/analysis.ts` should POST `{ source }` to `POST /api/v1/analysis?mode=gemini` (or `mode=rules`), using 0-based Unicode code-point offsets (`Array.from(source)`).
- New backward-compatible response fields available for UI consumption:
  - `Finding.classification`, `discovery_category`, `fact_type`, `reason`, `why_it_matters`, `consequences`, `suggested_clarification`, `dependencies` (including new status `"Requires client clarification"`).
  - `Question.group`, `why_it_matters`, `allow_other`, `allow_unsure` (`options` still omits `"Other"` and `"Unsure"`).
  - `Metrics.completeness`, `scope_confidence`, `project_readiness`, `clarification_needed`, `ready_for_development`, `readiness_reason`.
  - `Analysis.domain`, `domain_profile`, `explicit_facts`, `interpretations_and_recommendations`, `unresolved_decisions`, `exclusions`, `suppressed_irrelevant`, `latency_ms`.

## Next Recommended Task

- Expand the scoped decision and multilingual regression corpus using fictional inputs before further integration.

### Earlier roadmap

- Commit Stage 3A on `backend` (after user approval) and begin Phase 2 (Supabase schema + Auth + Project/Portal APIs).

## Stage 4C authentication, 2027-01-01

Replaced the pending 20270101060000 SQL file with 20270101064941 from the connected project migration history. Verified the local SQL against the recorded statement. No deployment was run. The current API exposes both Google routes and guest transfer.

## Backend workflow handoff

Use [API contract](api-contract.md) and [testing guide](backend-testing-guide.md). Keep backend branch in BriefReady-Akshaya. No frontend source changed. Migration 8 is deployed as 20270101083116_project_workflows. Do not reapply. Verify the resulting history version and run staged PostgREST acceptance checks. The new cleanup job removes expired or revoked guest trees. The live password, guest, RLS and submission checks passed and removed their fixtures. 110 tests passed with PostgreSQL WASM and opt-in Gemini. Configure SMTP and Google separately and implement the two public fragment routes. See [completion report](backend-completion-report.md) for all boundaries.

<!-- Merged from frontend branch -->
- Begin **Phase 2**: Design and apply initial `supabase/migrations/` schema, implement authentication + guest recovery endpoints in `backend/`, and build the landing page + same-page brief editor shell in `frontend/`.


## Frontend review · 2026-12-31

On frontend, open http://localhost:5173/preview for the local demo. Overview summarizes scope and decisions. Requirements links evidence, Clarify manages questionnaires, Play My Project walks through possibilities, Brief collects exports and resources, and Activity covers alignment, responses and revisions. Metrics omit resource credit when no resources are required.

Typecheck and production build passed. Vitest passed 11 tests and Playwright passed 19 Chromium tests. Desktop and mobile captures are in docs/review. The root route checks health only. Authentication and sharing are local simulations. Playback uses topic rules. Next review the screens with the owner and confirm the live request and response schemas with the backend team.

## Stage 4C authentication, 2027-01-01

Live Sign In uses the shared Supabase client for email registration, login, recovery, session restoration and local logout. FastAPI handles the Google PKCE exchange and guest cookies. The preview stays separate. Chromium checked guest creation, cancellation and expired email links. Google was disabled in public Auth settings. Real email, Google and cross-account tests remain pending. Analysis is still tab-only and has no persisted project ID for transfer.

## Stage 5A · 2027-01-01

Active work remains on backend in BriefReady-Akshaya and frontend in BriefReady-Vaishnavi. Run the paired services on ports 8000 and 5173. Chrome verified guest transfer, signed-in sessions, nested project creation, Telugu sharing, response review, AI reanalysis, comparison and account isolation on temporary fixtures. Preserve the deployed migration. Next verify email registration with an authorized deliverable inbox and configure OAuth separately. The Stage 5A report and screenshots are in the parent workspace.


## Stage 6A · 2027-01-01

Akshaya remains on backend. Vaishnavi frontend was read-only. See [Stage 6A](stage-6a-verification.md) for integration and production checks. Follow playback edges, retain canonical answers through language switches and label machine translations. Verify judge OAuth and actual email completion before the demo.


## Stage 7A · Design Alignment Studio · 2027-01-01

Backend branch remains in BriefReady-Akshaya. AntiGravity owns frontend changes and full-site assets. Use the [API contract](design-alignment-api-contract.md), [routing and asset handoff](design-alignment-frontend-handoff.md) and [verification report](stage-7a-verification.md). No remote SQL or deployment. Local migration 9 awaits authorization. Do not automatically create a guest for account workflows.

<!-- Merged from frontend branch -->
