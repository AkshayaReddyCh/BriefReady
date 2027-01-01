# Stage 7A · Backend verification · 1 January 2027

**Release status · PARTIAL.** The backend and isolated database implementation are available for integration. No Studio migration, deployment, credential change or external invitation was made. Production Studio controls must remain disabled until the database and previews are ready.

- [API contract and change log](design-alignment-api-contract.md)
- [AntiGravity routing, integration and asset handoff](design-alignment-frontend-handoff.md)
- [Pending SQL for approval](../supabase/migrations/20270101150000_design_alignment.sql)
- [Earlier Stage 6B frontend verification](stage-6b-verification.md)

## Authentication diagnosis

The exact paraphrased wording did not occur in the inspected source. The actual 401 “Guest session required.” originates in api/v1/projects.guest_id. App.tsx deliberately avoids restoreGuest when an account is present. FreelancerDashboard's quick analysis opens Workspace, which renders LiveProject even for a freelancer. Its persistence path calls getGuestProject and createGuestProject. Its translation preview calls previewGuest. services/workflow.ts excludes bearer authentication for guest access. The first persistence request, preview or sharing operation can therefore require a cookie that an account intentionally never created. A stale guest cookie can also select an unrelated guest workflow. Stateless /analysis itself has no guest requirement.

Verified bearer requests on /projects/{pid} already selected freelancer_id before cookies. Changing that owner check to accept guest ownership instead would weaken isolation. Invalid or empty Authorization is rejected. Optional guest discovery now returns null for no transferable session, while required guest operations retain their checks. The account preview and standalone project endpoints remove the need for a guest-only call. Bearer JWT validation is shared by Google and password sessions. The inspected Supabase client has auto refresh enabled. No evidence implicated a JWT refresh defect, though the UI needs to await session initialization and respect refresh errors. The browser routing fix belongs to AntiGravity. It is still required.

## Verification matrix

PASS means the listed behavior was exercised within the stated boundary. PARTIAL means limitations remain. BLOCKED identifies dependencies outside the local backend. NOT IMPLEMENTED identifies deliberately omitted optional behavior.

| Feature | Status | Evidence and boundary |
|---|---|---|
| Account-only creation and owner access | PASS | Two temporary email identities on the configured Supabase test project with real JWTs and the FastAPI test client. Created an unassigned project without guest ownership, applied a rules review, played V1, previewed a draft, published and revoked a link, read versions, analysis, export and recommendations. No Studio writes against the hosted database. |
| Account isolation and token precedence | PASS | Other account returned 404. A stale cookie did not affect the owner's valid bearer. Bad bearer returned 401. Guest tests also reject malformed headers and bad CSRF. |
| Google login and signed-in quick flow | PARTIAL | Same bearer dependency, prior Stage 5B Google success. No fresh Google browser login. Signed-in quick mode must adopt the documented account calls. |
| Guest expiry, cleanup and transfer | PASS | Isolated native PostgreSQL verifies guest expiry, rollback-tested purge, transfer preservation and loss of former guest authority. Existing default 72 hours unchanged. |
| Catalogue metadata | PASS | Seven stable planned full-site records in five categories covering six visual directions, versioned identifiers, descriptive traits, preview slots, provenance and availability. No invented preview URLs. |
| Actual desktop/mobile references | BLOCKED | Zero approved assets. AntiGravity must supply complete previews and rights metadata. Existing JSON and an empty asset allowlist intentionally prevent publication. |
| Recommendations | PARTIAL | Deterministic profile matching, style diversity, explicit generic fallback and stable ordering tested on synthetic metadata. English preference terms are heuristic. No real preview ranking has been visually evaluated. |
| Secure preference collection | PASS | Isolated FastAPI and PostgreSQL checks for one or several references, none, undecided, recommendation request, optional notes, URL validation, submitted preference recovery, offer membership and version checks. Client URLs are never fetched. Reference selection tests use a test-only manifest. |
| Questionnaire lifecycle | PASS | Pending link only, exact project and revision, closed/expired links denied, replay conflict, replacement of a closed unanswered offer, frozen metadata and explicit preference reuse. Client submits design before functional answers. |
| Visual comparison and feasibility | PASS | Client preferences remain immutable beside the proposed direction. Private feasibility never appears in the client response. Feedback and changes remain distinct from consent. |
| Separate blind visual interpretations | NOT IMPLEMENTED | Optional. No new independent text pair is collected. The existing functional workflow still enforces blind submission. |
| Revision consent | PASS | Distinct client mail capability and owner JWT or guest with CSRF. Both votes on one revision required. Rejection, revision reset, historical votes, stale links and repeat submissions tested locally. An inbox link is a possession factor. Forwarding or a guest nominating their own address cannot establish independent real-world identity. |
| Visual mail delivery | PARTIAL | Local SMTP capture exercises token construction and privacy with real local SQL. No external email, spam-folder, redirect or inbox receipt test. A race after SMTP acceptance may leave an unusable link because authorization is rechecked before activation. |
| Dashboard, notifications and activity | PASS | Local role checks and dashboard tests. RPC writes status/activity and notifications inside the project transaction. One notification for competing duplicate submissions, one for each accepted side vote. Separate visual_pending count, recent visual_status and existing polling. No Realtime schema change. |
| Brief and readiness | PASS | Export keeps functional text, human edits, suggestions, scope, answers, deliverables and resources. Only agreed visual revisions populate approved_visual_direction. Outstanding required rounds prevent readiness.ready. Nonvisual projects can skip. Brief saves retain omitted edits. Explicitly clearing a field is allowed. Concurrent manual edits still use the existing last-write behavior. |
| Shared Decision Panel | PARTIAL | Requirements retain r_ IDs, remaining questions q_ IDs and answer_sources provides historical question/answer/submission identifiers and offsets. Approved scope revisions and evidence are available. Free-text clarification lacks guaranteed structured mappings and edited deliverable labels are not stable IDs. |
| Play My Project | PASS | Existing actor, entry, edges, branch, outcome, exclusion, dependency, blocker, question and evidence fields preserved. /play adds version. Stage 6A graph regressions and Stage 6B browser paths cover unchanged behavior. No hardcoded design simulation. |
| Multilingual and AI workflows | PASS | Opt-in Gemini coverage includes three independent extractions, live comparison and a Telugu analysis translated to four locales, submitted and applied to V2. A prior provider run failed integrity checks. No guarantee of arbitrary translation availability. Studio free text remains verbatim. |
| RLS and concurrency | PASS | Separate native PostgreSQL 17.12 connections, two competing submissions and proposals, distinct simultaneous approvals, replay rejection, denied direct table and RPC access for anonymous and authenticated roles. No remote concurrency claim. |
| Hosted Studio and redesigned frontend | BLOCKED | Requires explicit migration authorization, reviewed assets, production SPA routing and Stage 7C integration. No deployment attempted. |

## Schema and security

Reviewed the 28-table baseline and eight existing migration files. One additive file introduces design_rounds and a service-only design_action function. Composite FKs bind project/version and questionnaire/link/revision. Project/guest deletion cascades through existing relationships. RLS is enabled. Browser roles lack table and function privileges. The RPC validates exactly one identity, checks current version and ownership, binds approval digests to the project, recipient and deadline, locks the affected rows, and writes notifications with successful changes. Functional approvals remain separate because their schema requires a functional decision and registered participant. No new account, catalogue or generic decision table is needed.

Migration file SHA-256 for review is 2BA4A285ACB10644983A22E888728854F5BBDEA21C99E1FC8EE8DAFA6E60F298. Only this ninth file is proposed. Never replay the other eight. Local tests simulate the Supabase Auth schema and omit the preexisting pgcrypto extension installation. The live schema was not independently diffed in this phase.

## Implementation choices and deployment

I chose one visual round per project version, a separate client approval email, a maximum of 12 offered designs and five external URLs, explicit reuse after version changes and a 48-hour approval lifetime capped by guest expiry. The Studio uses existing SMTP, static hosting, polling and Supabase. There are no new runtime services or environment secrets. For production verify HTTPS, CORS, no logging of fragments, /design fallback, SMTP delivery, exact allowlisted historical assets, database grants, PostgREST visibility, operator monitoring and shared ingress limits. Existing clients continue to work before deployment. Missing Studio RPC is specifically tolerated for export and dashboard.

## Files and reproducibility

- Backend code in app/main.py, app/core/security.py, app/api/v1/{projects,sharing,history,design}.py, app/services/{design,portal}.py and app/knowledge_base/design.v1.json.
- Database file in supabase/migrations/20270101150000_design_alignment.sql. No changes to migrations 1–8.
- Added backend/tests/test_design.py, tests/native_design.py and tests/design_concurrency.cjs. See [testing guide](backend-testing-guide.md) for the optional isolated native setup.
- Updated PROGRESS.md and documentation for the contract, decisions, handoff, feature tracker, testing, database, production and stage reports. No frontend source files changed in Stage 7A.

Initial test runs exposed shared test-client quota contention and occasional AI translation rejection. Isolated test identities keep production limits intact. Retry instructions now emphasize distinct options and preserved numbers. A hosted test-user cleanup initially failed at the Auth endpoint. I verified the exact synthetic test project and two generated accounts, removed the project first and confirmed removal of both profiles. The only hosted writes were temporary existing-schema verification fixtures.

## Final test results

From backend with BR_LIVE_AI=1, the final python -m pytest -q --tb=line --show-capture=no --disable-warnings run passed 143 tests with 4 warnings in 64.82 seconds. This includes the 20 Stage 7A tests, which also passed independently. Both standalone node tests/postgres.cjs and the native PostgreSQL concurrency and permissions run passed. Hosted account checks covered existing schema only.
