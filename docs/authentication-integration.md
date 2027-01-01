# BriefReady — Frontend Authentication & Guest Integration Guide

> **Audience**: Frontend (`D:\MEETANDHACK\BriefReady-Vaishnavi`, branch `frontend`).

See [Google OAuth setup and callback contract](google-oauth.md) for both sign-in methods, session handling and guest transfer.

## Previously verified baseline before Google integration

- Supabase project **`kwhpgwhcccxbzmmmwsyn`** is live with 6 deployed migrations (`20270101052310..20270101052447`), 26 tables, 26 RLS-enabled tables, 26 policies, 49 foreign keys, 18 triggers, and 95 indexes.
- `GET /api/v1/db/ready` returns **`200 OK`** (`status: "ready"`).
- `POST /api/v1/auth/guest` / `GET /api/v1/auth/guest` / `DELETE /api/v1/auth/guest` verified live with `HttpOnly` cookie, CSRF enforcement (`403` on missing token), revocation, and `72h` TTL (`cleanup_expired_guest_sessions` scheduled hourly in FastAPI lifespan).
- Direct authenticated writes are restricted by database grants to: `freelancer_profiles(full_name, business_name, default_language)`, `clients`, `projects` (selected columns), `notifications(is_read)`, and `deliverables(label, is_completed, display_order)`. All other writes go through FastAPI.

## Safe Public Environment Variables (`frontend/.env`)

```env
VITE_API_BASE_URL=http://localhost:8000
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

## Persistent workspace integration

Use the [current API contract](api-contract.md#current-integration-contract) for all new routes. Start anonymous analysis without creating a project. When persistence is necessary, validate GET /api/v1/auth/guest then GET /api/v1/guest/project using the cookie. If the latter returns 404, POST the original request and project name with CSRF. After sign-in, first verify /auth/me. Load the temporary project without a bearer, confirm its name and target email with the user, and send the explicit transfer with both credentials. Assign a registered client by PATCH afterward. Reset cached project state on account changes.

Do not use the Google callback route for public questionnaire or alignment links. Separate routes /questionnaire and /alignment consume fragment credentials, clear the fragment and use the matching portal endpoints. Stage 4C frontend files remain unchanged. Google remains externally configured.

> Never put `SUPABASE_SECRET_KEY`, `SUPABASE_JWT_SECRET`, or `GEMINI_API_KEY` in `frontend/`.

## Freelancer Auth Flow (`@supabase/supabase-js`)

1. **Signup**: `supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${origin}/` } })`
   - If email verification is enabled in the Supabase dashboard, show a verification prompt until the user clicks the confirmation link.
2. **Login**: `supabase.auth.signInWithPassword({ email, password })`
3. **Session Restoration**: `supabase.auth.getSession()` on app mount + `supabase.auth.onAuthStateChange(...)`.
4. **Logout**: `supabase.auth.signOut()`.
5. **Password Reset**:
   - Initiate: `supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/reset-password` })`
   - Complete: `supabase.auth.updateUser({ password: newPassword })`
   - Add `http://localhost:5173/reset-password` (and production URL) to Supabase Auth **Redirect URLs**.

## Backend Authorization Header & CORS

- For protected backend endpoints (`GET /api/v1/auth/me`, `GET /api/v1/profile`, `PATCH /api/v1/profile`):
  ```http
  Authorization: Bearer <supabase_access_token>
  ```
- BriefReady backend verifies **ES256/RS256/EdDSA** tokens via Supabase JWKS (`/.well-known/jwks.json`) with optional `HS256` fallback. No legacy `SUPABASE_JWT_SECRET` is required on the frontend or backend.
- Include `credentials: "include"` on `fetch()` calls to guest endpoints so `HttpOnly` cookies are sent/stored. CORS `ALLOWED_ORIGINS` must list the exact frontend origin (e.g. `http://localhost:5173`).

## Guest Session Flow (No Login Required)

- `POST /api/v1/auth/guest` — Creates an ephemeral guest session (`GUEST_TTL_HOURS`, default 72h), sets `HttpOnly` cookie `briefready_guest` and readable cookie `briefready_guest_csrf`, and returns `{ session_id, status, expires_at, ttl_hours, csrf_token }`.
- `GET /api/v1/auth/guest` — Validates active guest session via cookie (or `X-Guest-Token` header). Returns `401` when missing, expired, or revoked.
- `DELETE /api/v1/auth/guest` — Revokes the guest session and clears cookies. Requires `X-CSRF-Token: <csrf_token>` header when using the `HttpOnly` cookie (`403` on missing/mismatched CSRF token).

## Profile & Identity Endpoints

- `GET /api/v1/auth/me` — Returns `{ id, email, role, profile_initialized }` and idempotently initializes `freelancer_profiles` if migrations are applied.
- `GET /api/v1/profile` — Returns the authenticated freelancer's `freelancer_profiles` row (creates one idempotently if missing).
- `PATCH /api/v1/profile` — Updates `{ full_name?, business_name?, default_language? }` (`en | te | hi | mr | kn`). Sending `id` or `email` returns `422`.

## Common Error Responses

```json
{ "error": { "code": "HTTP_401", "message": "Bearer authentication required." } }
{ "error": { "code": "HTTP_403", "message": "Invalid or missing CSRF token." } }
{ "error": { "code": "HTTP_503", "message": "Database is not configured on this server." } }
```
