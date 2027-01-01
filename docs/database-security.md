# BriefReady — Database Security & RLS Architecture

## Core Security Guarantees

1. **Freelancer Isolation (`auth.uid()`)**:
   - `freelancer_profiles`, `clients`, `projects`, `notifications`, and all project-scoped child tables enforce `freelancer_id = auth.uid()` via PostgreSQL Row Level Security (`0005_rls_policies.sql`).
   - One freelancer cannot read, insert, update, or delete another freelancer's clients, projects, analyses, or submissions.
2. **Backend Ownership Enforcement (`service_role` Defense-in-Depth)**:
   - Because server-side Supabase clients using `SUPABASE_SECRET_KEY` bypass RLS, `backend/app/core/security.py` verifies Supabase JWTs via **modern asymmetric JWKS (`ES256`/`RS256`/`EdDSA`, verified live on this project as `ES256` `P-256`)** with optional `HS256` fallback, and `backend/app/database/repositories.py` explicitly verifies `freelancer_id == authenticated_user.id` and `guest_session_id == validated_session.id` before every operation.
   - Privileged `SECURITY DEFINER` RPCs (`submit_client_questionnaire`, `cleanup_expired_guest_sessions`) explicitly revoke `EXECUTE` from `PUBLIC`, `anon`, and `authenticated` and grant only to `service_role`.
   - Guest cookie mutations enforce double-submit CSRF protection (`briefready_guest_csrf` cookie matched against `X-CSRF-Token` header).
   - User-supplied owner IDs in request bodies are never trusted.
3. **Guest Session Isolation & 72h Expiry**:
   - Guest sessions use 256-bit URL-safe opaque tokens (`secrets.token_urlsafe(32)`). Only the `SHA-256` hex digest (`token_digest`) is stored in `guest_sessions`.
   - Direct `anon` and `authenticated` access to `guest_sessions` is denied (`USING (FALSE)`).
   - `GuestSessionRepository` and `cleanup_expired_guest_sessions()` enforce `GUEST_TTL_HOURS=72` and clamp any guest share link's `expires_at` so a questionnaire cannot outlive its guest session.
4. **Secure Client Portal Sharing**:
   - Share links store only `token_digest` (`SHA-256`) and bind to an immutable `questionnaire_revisions.id`.
   - Clients never receive internal AI analysis, freelancer notes, or other projects/clients.
   - `submit_client_questionnaire()` locks the share link row (`FOR UPDATE`), rejects `Revoked`, `Expired`, or already-submitted (`status <> 'Pending'`) links, and enforces `UNIQUE (share_link_id)` on `client_submissions`.
5. **Credential Hygiene**:
   - `SUPABASE_SECRET_KEY`, `SUPABASE_JWT_SECRET`, and `GEMINI_API_KEY` remain strictly on the backend (`repr=False` in `Settings`) and are never exposed to `frontend/`.

## Workflow security review

The connected project returned two SECURITY DEFINER functions in public and private combined. Both private.briefready_profile and private.briefready_session_active have an empty search path and neither anon nor authenticated has execute. The new migration uses invoker functions. It revokes direct authenticated reads of independent interpretations to prevent reading the opposing position before submitting. Service-role calls scope ownership in FastAPI and recheck workflow mutations in SQL. Keep private unexposed.

Public questionnaire links and client approval invitations are separate bearer capabilities. Never copy an approval invitation into a freelancer response. The mailbox must be trusted and independently verified by the parties. Possession of a forwarded email proves capability possession only. SMTP invitation delivery is an external dependency. Profile and most API paths validate signed JWTs locally until expiration. Guest transfer additionally verifies the live session. Use short JWT lifetimes and revocation-aware ingress for stricter logout requirements.

Limits are process-local per source IP, 150 API requests and 15 costly actions in 60 seconds. Configure trusted proxy boundaries, shared ingress quotas, request ceilings and logging redaction before scaling. The submission RPC checks link, revision and duplicate constraints. FastAPI performs full conditional and typed answer validation first. Untrusted model content cannot name the acting party, grant approval or call tools. Mask private details before submitting to external AI. Server-side automatic PII redaction is not guaranteed. Do not render model, client or freelancer text as HTML.

Review the new purge behavior before deployment. The previous job marked rows expired. The new job deletes expired or revoked guest trees. Local PostgreSQL tests checked cascades with immutable revisions and verified transferred projects survive.


## Stage 7A · Design Alignment Studio · 2027-01-01

Studio has RLS enabled and no browser table access. The security definer RPC uses an empty search path and execution granted only to service_role among API roles. Identity comes from the verified API context or the digest of one scoped capability. Approval links are bound to a current project, revision and recipient. Rotation, revocation, ownership transfer and expiry prevent reuse. Never fetch reference URLs. Guest-supplied recipient identity cannot be independently established. No admin/service credentials belong in the frontend.
