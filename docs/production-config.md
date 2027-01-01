# BriefReady — Production Configuration Checklist

## 1. Required Production Environment Variables (Values Omitted)

### Backend (`backend/.env` or Host Secrets)
- `APP_ENV=production`
- `APP_ORIGIN=https://<production-frontend-domain>` (bare origin, no trailing slash)
- `ALLOWED_ORIGINS=https://<production-frontend-domain>`
- `SUPABASE_URL=https://kwhpgwhcccxbzmmmwsyn.supabase.co`
- `SUPABASE_PUBLISHABLE_KEY=<supabase-publishable-key>`
- `SUPABASE_SECRET_KEY=<supabase-secret-key>` *(server-only)*
- `GEMINI_API_KEY=<gemini-api-key>` *(server-only)*
- `GEMINI_MODEL=gemini-3.5-flash-lite`
- `GUEST_TTL_HOURS=72`
- `SMTP_HOST=smtp.gmail.com` *(or verified provider)*
- `SMTP_PORT=465` *(implicit TLS / `SMTP_SSL`)*
- `SMTP_SENDER=<authorized-sender-email>`
- `SMTP_USERNAME=<smtp-username>`
- `SMTP_PASSWORD=<smtp-app-password-or-api-key>` *(server-only)*

### Frontend (`frontend/.env`)
- `VITE_API_BASE_URL=https://<production-api-domain>`
- `VITE_SUPABASE_URL=https://kwhpgwhcccxbzmmmwsyn.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY=<supabase-publishable-key>`

## 2. Google OAuth Production Requirements (`briefready-519510`)
- **Current status**: `Testing` audience (`1` test user: `akshayareddycheguri5708@gmail.com`). Judges and external users cannot sign in until they are either added as test users (up to 100) **or** the app is published to **In Production** in Google Auth Platform.
- **Authorized JavaScript Origins**: Add `https://<production-frontend-domain>` (remove `http://localhost:5173` from production-only clients).
- **Authorized Redirect URIs**: Keep `https://kwhpgwhcccxbzmmmwsyn.supabase.co/auth/v1/callback`.

## 3. Supabase Auth Production URLs (`kwhpgwhcccxbzmmmwsyn`)
- **Site URL**: `https://<production-frontend-domain>`
- **Allowed Redirect URLs**:
  - `https://<production-frontend-domain>/`
  - `https://<production-frontend-domain>/auth/callback`
  - `https://<production-frontend-domain>/reset-password`

## 4. Security, CORS, HTTPS & SMTP Limits
- `Settings.production_origins` enforces exact `https://` origins (rejecting `localhost`, wildcards, paths, queries, or credentials in URLs) when `APP_ENV=production`.
- Client alignment invitations are built dynamically from `APP_ORIGIN` (`APP_ORIGIN + "/alignment#token=<opaque>"`), never hardcoded to localhost.
- **Gmail SMTP limit**: ~500 emails/day on personal Gmail accounts; use a verified domain provider (Resend / Brevo / Postmark) for high-volume production traffic.
- Configure **Supabase Auth custom SMTP** separately from **Backend `SMTP_*`** (they do not share credentials automatically).


## Stage 7A · Design Alignment Studio · 2027-01-01

No new runtime environment keys. Existing SMTP SSL and APP_ORIGIN build the /design fragment link. Add the SPA fallback, keep HTTPS exact CORS origins and suppress fragment logging. Ship reviewed complete site previews and retain historical versions. Include app/knowledge_base/design.v1.json in the build. The ninth migration is pending explicit approval. Do not replay migrations 1–8. After approval verify PostgREST schema visibility, grants, cross-account access, mailbox delivery, revoked links, parallel votes, dashboard polling and export before enabling the Studio.
