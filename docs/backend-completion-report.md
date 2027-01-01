# Backend completion checklist

Baseline on 1 January 2027. Seven deployed migrations including 20270101064941 were synchronized. Database ready, 89 tests passed, live Gemini returned 20 findings and 16 questions for a bakery site. The frontend preview is local. The live frontend uses Auth and stateless analysis. Neither client-side demo state nor URL-embedded questionnaires establish database ownership.

|Phase|Baseline|Acceptance check|
|---|---|---|
|0|Synchronized|Readiness and migration history|
|1|Partial|Two real accounts and external Google provider|
|2|Repository only|Scoped CRUD, transitions and dashboard|
|3|Stateless analysis|Transactional history|
|4|In-memory generation|Persist, edit, translate and publish|
|5|Repository only|Opaque revocable public access|
|6|Submission RPC|Typed branching, receipts and replay|
|7|Missing|Review and apply once|
|8|Schema only|Immutable snapshots and impact|
|9|Linear steps|Grounded journeys and checkpoints|
|10|Schema only|Independent decisions and approval history|
|11|Partial metrics|Resources and readiness gates|
|12|Browser only|Editable structured export|
|13|Partial|Isolation, retention and limits|
|14|Seven deployed|Validate additions off production|
|15|Unit suite|Record live and isolated coverage separately|
|16|Partial|API, test and deployment handoff|

## Final backend status, 1 January 2027

The backend is running locally on port 8000. The supplied SQL is [20270101083116_project_workflows.sql](../supabase/migrations/20270101083116_project_workflows.sql). Stage 5A update — migration 8 is already deployed. No existing migration was replayed. A live read-only preflight showed 26 tables, 26 policies, seven matching migrations, no existing versions or questionnaire drafts, no multi-project guest sessions and no guest projects eligible for purge at check time.

|Phase|Delivered|Verification boundary|
|---|---|---|
|0|Matched all seven local files to migration history and preserved backup directory|Live read-only|
|1|Existing PKCE, password Auth, profiles, guest ownership, CSRF and explicit transfer|Two real test password sessions and live transfer. Google, email confirmation and recovery still need external testing.|
|2|Client and project lifecycle, search, pagination, dashboard, notifications and recent activity|Live CRUD, API and RLS isolation. Dashboard evaluated in isolated PostgreSQL.|
|3|Staged analysis, transactional normalized persistence, evidence and history|Live Gemini and isolated PostgreSQL. Repeated uncached bakery requests returned identical missing IDs and corresponding question IDs.|
|4|Ordered editable canonical drafts, conditions, priorities, revisions, seven input types, Other and unsure, translation projections|Real Gemini on a Telugu input and 19-question five-language integrity check. Native-speaker quality review pending.|
|5|Owner and guest publication, digest-only storage, expiry, revocation, status and compose URLs|Publication isolated. Public retrieval and closed links exercised live. Public browser route still required.|
|6|Typed submission validation, manual clarification, atomic receipts, notifications and activity|Live submission against a temporary directly seeded immutable revision. Duplicate, invalid, expired and revoked cases passed.|
|7|Review Updated Details runs reanalysis on request and stages changes before explicit application|FastAPI with local database and real Gemini. No automatic overwrite on receipt.|
|8|Immutable versions, compare, dependency impact, carry-forward of unaffected consent and agreement snapshots|Isolated SQL and API. Conservative review on any changed finding.|
|9|Actor journeys, choices, pauses, exclusions, alternative edges and dependencies|Three product domains checked using the requirements projection, live Gemini generated an additional plan. Rendering remains frontend work.|
|10|Blind interpretations, normalized comparisons, AI explanation endpoint, revision-specific voting, rejection and invalidation|Local API and SQL. SMTP transport captured in memory. No real client mail sent. Live AI comparison quality still needs evaluation.|
|11|Deterministic analysis metrics, resources, deliverables and combined readiness|Unit and isolated API tests. No binary upload service.|
|12|Separate human edits, acceptance criteria, responsibility lists, deliverable progress, scope and questionnaire export|Isolated API. Print/PDF belongs in the frontend.|
|13|Scoped reads, database write guards, origin validation, no-store, CSRF, typed limits, redacted validation errors, cleanup|Live cross-owner checks, isolated purge and transfer tests, two private definer functions audited. Shared rate limits and load testing remain deployment work.|
|14|One new migration with no changes to historical SQL|All eight loaded in isolated PostgreSQL. No live deployment or post-deployment advisor results.|
|15|110 pytest passes with PGDIR and BR_LIVE_AI=1, four Supabase SDK deprecation warnings, standalone transaction checks and two live scripts|Local adapter exercises SQL without PostgREST. Live tests exercised deployed functions only.|
|16|[API contract](api-contract.md), [testing guide](backend-testing-guide.md), [schema](database-schema.md), [security](database-security.md) and deployment instructions|Frontend clone read-only. No Git commit, push or branch switch.|

## Remaining risks and handoff

1. Deploy the reviewed SQL through the connected project, synchronize the resulting version and run the full PostgREST sequence on staging. Until then, routes using the new RPCs, tables or columns cannot complete. Do not manually replay any baseline migration.
2. Add browser integration for the project workspace, polling, public questionnaire and alignment fragment routes. Local preview links use a different format. Guest access is cookie-based. A separate cross-device guest recovery link is not provided.
3. Configure Google, SMTP and production HTTPS origins. Confirm the intended client mailbox independently. An emailed credential proves possession of the link. It cannot establish legal identity or prevent forwarding. Expired access tokens are rejected but local JWT checks cannot detect every logout immediately.
4. The model may return unsupported text or vary on other inputs. Review evidence and translations before publishing. The combined input ceiling is 12,000 code points. Free-text clarification is subject to extraction and may need a further explicit decision. An all-unsure submission remains unresolved. Project approval summaries record item consent only.
5. Production release still needs traffic tests, distributed rate limiting for multiple workers, monitoring, rollback practice and an independent security review. No real Gmail or WhatsApp delivery was attempted.
