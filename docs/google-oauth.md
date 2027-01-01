# BriefReady Google OAuth setup

Backend preparation only. The new migration and real sign-in still require staging verification. The browser callback page and SDK integration belong to the future frontend stage.

## Configure the services

1. In Google Cloud Console, create or select the project. In Google Auth Platform configure Branding, support contact, Audience and test users for testing mode. Request only openid, email and profile. Create a Web application OAuth client under Clients. Add the app origins as authorized JavaScript origins for the corresponding environment.
2. In Supabase Authentication, open the Google provider. Copy its exact callback URL into Google's **Authorized redirect URIs**. For the existing hosted project this should be `https://kwhpgwhcccxbzmmmwsyn.supabase.co/auth/v1/callback`, even when the app runs locally. Check the dashboard value for custom domains. Save the Google client ID and secret only in the Supabase provider settings and enable Google. Keep nonce and verified email checks enabled.
3. Enable email/password, confirmed email and new registrations. Disable anonymous sign-in and manual identity linking. Let [Supabase automatic linking](https://supabase.com/docs/guides/auth/auth-identity-linking) handle eligible verified identities. Never merge users by email, aliases, profile fields or metadata. Different Auth UUIDs remain separate. If linking fails, use the original login method and investigate in Auth.
4. In Authentication URL Configuration set Site URL to the app origin. Allow the exact callback, confirmation root and reset URLs below. Use separate development and production projects where possible. Remove development redirects from production. Replace example domains before deployment.

| Setting | Development | Production example |
|---|---|---|
| APP_ORIGIN and ALLOWED_ORIGINS | http://localhost:5173 | https://app.example.com |
| OAuth redirect | http://localhost:5173/auth/callback | https://app.example.com/auth/callback |
| Email confirmation | http://localhost:5173/ | https://app.example.com/ |
| Password reset | http://localhost:5173/reset-password | https://app.example.com/reset-password |
| API | http://localhost:8000 | https://api.example.com |

5. Set APP_ENV to development or production. Use bare origins without trailing slashes, same-site API hosting and HTTPS in production. Keep localhost consistent across ports. Set backend SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY for the same project. Use SUPABASE_SECRET_KEY only for server database access. Leave SUPABASE_JWT_SECRET empty for asymmetric signing. Never expose service-role credentials, JWT secrets or Google secrets in a browser build.
6. Apply `supabase/migrations/20270101060000_auth_and_transfer.sql` after the existing six migrations in staging. Keep private outside exposed Data API schemas. Verify trigger permissions before production because a failing auth trigger can block sign-ins. Confirmed accounts get one profile per Auth UUID. Conflicts preserve saved fields. Existing accounts can also initialize through GET /api/v1/auth/me.

## Future browser contract

Use one Supabase JS client with persistSession and autoRefreshToken enabled. Use the existing [email/password flow](authentication-integration.md). Keep SDK automatic URL parsing off for the Google callback and handle email confirmation and reset on their own routes. Use a trusted origin and credentials include for both POST requests.

1. Both Google buttons POST to `/api/v1/auth/google/start`. Navigate the current tab to the returned url. The backend generates an S256 challenge and stores the verifier in a ten-minute HttpOnly cookie. Starting again replaces the pending flow.
2. Serve /auth/callback directly on reload. Before analytics or other requests, read code or error from the URL, remove query and fragment via history.replaceState and POST only {"code":"..."} or {"error":"access_denied"} to `/api/v1/auth/google/callback`. Prefer errors over codes. Suppress referrers, redact query strings in hosting logs and never log auth payloads. Ignore arbitrary return URLs. If the user closes the tab the cookie expires. On cancellation or failure show a retry option and leave guest data alone.
3. Only after HTTP 200 pass the returned access_token and refresh_token directly to supabase.auth.setSession. Check its error. Never put credentials in URLs or extra storage. Use getSession on reload and onAuthStateChange for refresh and account changes. Clear previous account caches before switching. Send only the Supabase access token as Bearer to FastAPI. Require a successful /api/v1/auth/me with profile_initialized true before onboarding.
4. On logout await supabase.auth.signOut({ scope: "local" }) to revoke this session, clear cached data and pending UI, and return to a fixed public route. If revocation fails lock the UI and retry before reporting success. Existing JWTs can remain valid until expiration. Use short access token lifetimes. Transfer also checks the live session.
5. Show the active guest project and signed-in account. Only after explicit confirmation POST `/api/v1/auth/guest/transfer` with {"project_id":"<uuid>","confirm":true}, Bearer token, guest cookies and X-CSRF-Token from guest creation. Declining sends no request. The transaction consumes the guest session, keeps the project ID and history, revokes pending guest links and leaves client assignment empty. A session with multiple projects is rejected to avoid stranding data. A 409 requires rechecking session and project availability.

## Live acceptance checks

Use real Google test users. Check cancellation, expired and replayed codes, reload, logout and a second account. Confirm a verified password user signing in with matching Google email retains the same UUID, edited profile and projects. Verify unrelated accounts cannot read or update them through FastAPI or RLS. Try wrong guest cookies, expired sessions, declined transfer and concurrent transfer attempts. Confirm one successful move, no replay, retained submissions and revoked guest access.

See [Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) and [redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls).
