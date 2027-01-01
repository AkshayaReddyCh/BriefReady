# BriefReady — Stage 8B: Safe Git Integration & Production Deployment Plan

**Date:** 2027-01-02  
**Status:** Preparation Complete — **Not Yet Deployed Publicly** (awaiting user approval for Git pushes, hosting authentication, and Google OAuth audience promotion)  
**Design Freeze:** Frontend UI is officially **frozen**. Zero visual redesign performed.

---

## 1. Phase 1 — Safe Git Integration Plan

### Actual Repository State
Both workspaces share the exact same GitHub remote: `https://github.com/AkshayaReddyCh/BriefReady.git`

| Workspace | Branch | HEAD | Uncommitted Work |
|---|---|---|---|
| `D:\MEETANDHACK\BriefReady-Akshaya` | `backend` | `5edd934` (same as `origin/main`, `origin/backend`) | Backend API, intelligence engine, 9 synced Supabase migrations, tests, docs, `backend/Dockerfile`, `render.yaml` |
| `D:\MEETANDHACK\BriefReady-Vaishnavi` | `frontend` | `23cc407` (1 commit ahead of `5edd934`) | Frozen redesign, `AboutStory`, `DesignAlignmentStudio`, `I18nContext`, reference hero JPGs, tests, docs, `frontend/vercel.json` |

### Overlapping Modified Files (Zero Source Code Conflicts)
Only **6 documentation files** overlap between the two working trees:
1. `PROGRESS.md`
2. `docs/agent-handoff.md`
3. `docs/api-contract.md`
4. `docs/decisions.md`
5. `docs/feature-tracker.md`
6. `docs/stage-8a-release-readiness.md`

### Secret & Artifact Hygiene Check
- Both `.gitignore` files exclude `.env`, `.env.*`, `node_modules/`, `frontend/dist/`, `backend/.venv/`, `__pycache__/`, `*.log`, `playwright-report/`, and `test-results/`.
- Prior regex secret scan across both repos returned **0 matches**.

### Recommended Integration Sequence (Requires Explicit Approval Before Running)
1. **Commit backend work** on `backend` branch inside `BriefReady-Akshaya` (review staged files; verify no `.env` or temp logs are staged).
2. **Commit frontend work** on `frontend` branch inside `BriefReady-Vaishnavi` (review staged files; verify no `.env` or `dist/` are staged).
3. **Create a clean integration branch** (e.g., `release/stage-8b`) from `main` (`5edd934`).
4. **Merge `backend`**, then **merge `frontend`** into `release/stage-8b` with `--no-ff` (preserves both teammates' full commit history).
5. **Resolve the 6 documentation overlaps** deliberately (keep backend API/schema facts + frontend UX/test history combined cleanly; use `BriefReady-Akshaya/docs/stage-8a-release-readiness.md` as canonical Stage 8A report).
6. **Re-run verification** on `release/stage-8b`:
   - `backend`: `uv run pytest -q`
   - `frontend`: `npx tsc --noEmit && npx vitest run && npm run build`
7. **Push `backend`, `frontend`, and `release/stage-8b`** (and merge/PR into `main` only after explicit approval).

---

## 2. Phase 2 — Recommended Production Hosting Topology (Free-Tier Friendly)

### Available Local CLIs
- `vercel` **59.20.0** — installed, currently **not logged in** (`loggedIn: false`).
- `render`, `railway`, `flyctl`, `netlify`, `gcloud`, `gh`, `docker` — not installed locally.

### Recommended Topology (Minimal Complexity, HTTPS, Free Tier)
| Layer | Platform | Config File Prepared | Notes |
|---|---|---|---|
| Frontend (React/Vite) | **Vercel** | `frontend/vercel.json` | Root Directory: `frontend`, Build: `npm run build`, Output: `dist`. Free HTTPS + SPA fallback. |
| Backend (FastAPI) | **Render** (Web Service, Docker) | `backend/Dockerfile` + `render.yaml` | Health check: `/health`. Free HTTPS. *Note: free tier sleeps after inactivity (~30–50s cold start).* |
| Database & Auth | **Supabase** (`kwhpgwhcccxbzmmmwsyn`) | Already deployed (9 migrations) | **Do not replay migrations.** |

### Critical Cookie / Same-Origin Security Note
- `backend/app/api/v1/auth.py` sets `briefready_guest` with `httponly=True`, `secure=True` (when `APP_ENV=production`), and **`samesite="lax"`**.
- **Recommended Option A (strongest security, no code change needed):** Add a Vercel reverse-proxy rewrite in `frontend/vercel.json` once the real backend URL exists:
  ```json
  { "source": "/api/:path*", "destination": "https://<REAL_RENDER_URL>/api/:path*" }
  ```
  and set `VITE_API_BASE_URL=""` (same-origin requests). Cookies remain **first-party same-site** with `SameSite=Lax`, `Secure`, `HttpOnly`, and CSRF protection intact.
- **Alternative Option B:** If calling a cross-site backend origin directly (`*.onrender.com` from `*.vercel.app`), `SameSite=Lax` blocks guest cookies on cross-site `fetch`. That would require switching to `samesite="none"` with `secure=True` (keeping CSRF token enforcement). Option A is strongly preferred.

---

## 3. Phase 3 — Production Environment Variables (Names Only — Never Commit Values)

### Backend (Render Environment Settings)
- `APP_ENV=production`
- `APP_ORIGIN=https://<production-frontend-domain>` *(exact HTTPS origin, no trailing slash)*
- `ALLOWED_ORIGINS=https://<production-frontend-domain>`
- `SUPABASE_URL=https://kwhpgwhcccxbzmmmwsyn.supabase.co`
- `SUPABASE_PUBLISHABLE_KEY=<secret>`
- `SUPABASE_SECRET_KEY=<server-only-secret>`
- `GEMINI_API_KEY=<server-only-secret>`
- `GEMINI_MODEL=gemini-3.5-flash-lite`
- `GUEST_TTL_HOURS=72`
- `SMTP_HOST=smtp.gmail.com`
- `SMTP_PORT=465`
- `SMTP_SENDER=<authorized-email>`
- `SMTP_USERNAME=<authorized-email>`
- `SMTP_PASSWORD=<server-only-app-password>`

### Frontend (Vercel Environment Settings)
- `VITE_API_BASE_URL=` *(empty when using Option A same-origin `/api` proxy, or `https://<backend-domain>`)*
- `VITE_SUPABASE_URL=https://kwhpgwhcccxbzmmmwsyn.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>`

---

## 4. Phase 4 — Authentication Readiness Checklist (After Public URL Is Known)

1. **Google Cloud Console (`briefready-519510`):**
   - Add `https://<production-frontend-domain>` to **Authorized JavaScript Origins**.
   - Keep `https://kwhpgwhcccxbzmmmwsyn.supabase.co/auth/v1/callback` in **Authorized Redirect URIs**.
   - Promote OAuth audience from **`Testing`** → **`In Production`** (or add every judge email as a test user if staying in `Testing`).
2. **Supabase Auth (`kwhpgwhcccxbzmmmwsyn`):**
   - Update **Site URL** to `https://<production-frontend-domain>`.
   - Add Allowed Redirect URLs:
     - `https://<production-frontend-domain>/`
     - `https://<production-frontend-domain>/auth/callback`
     - `https://<production-frontend-domain>/reset-password`
   - Keep email confirmation, password recovery, and Google OAuth enabled.

---

## 5. Phase 5 — Skipped Backend Tests, Warnings & Bundle Review

### 6 Skipped Backend Tests (`uv run pytest -rs -q` → `137 passed, 6 skipped, 4 warnings`)
All 6 skips are intentional environment/cost gates — **none represent broken production functionality**:
1. `tests/test_design.py:135` — Requires isolated PGlite *(already verified live against Supabase in Stage 7D)*.
2. `tests/test_design.py:328` — Requires isolated PGlite *(already verified live against Supabase in Stage 7D)*.
3. `tests/test_postgres_flow.py:127` — Requires isolated PGlite installation *(already verified live against Supabase)*.
4. `tests/test_postgres_flow.py:193` — Requires isolated PGlite installation *(already verified live against Supabase)*.
5. `tests/test_postgres_flow.py:293` — Opt in to live Gemini (`BR_LIVE_AI=1`).
6. `tests/test_stage6a.py:72` — Three uncached Gemini extractions (opt-in cost guard).

### 4 Pytest Warnings
- Upstream `DeprecationWarning` inside `supabase/_sync/client.py:320` (`timeout` and `verify` parameters). Non-blocking; no application defect.

### Frontend Bundle-Size Warning
- Main bundle `index-*.js` is `1,059.74 kB` (`313.14 kB` gzipped). `AboutStory` is already lazy-loaded (`32.52 kB`). Additional code-splitting is deferred to avoid touching frozen frontend architecture unnecessarily.

### 5-Language Localization & Contradictions
- `I18nContext.tsx` covers `en`, `te`, `hi`, `mr`, `kn` for `LiveProject`, `ProjectWorkspace`, and `FreelancerDashboard`, with dynamic questionnaire translation via `/api/v1/questionnaires/translate`. Frozen landing/`AboutStory` remain primarily English.
- Implicit wording (`"no online ordering, but payment option"`) is intentionally routed to clarification rather than falsely escalated to a hard contradiction.

---

## 6. Phase 6 — Public Production Verification Checklist (Run After Deployment)

Once the public HTTPS URLs are live, verify **all 19 items** against the public URL (not localhost):
1. Public landing page & About page  
2. Guest analysis  
3. Registered freelancer auth (email + Google)  
4. Dashboard, client creation & projects  
5. Live Gemini analysis  
6. Evidence highlighting  
7. Multilingual questionnaire  
8. Secure sharing link (must contain public domain, never `localhost`)  
9. No-login client portal (separate unauthenticated browser context)  
10. Play My Project  
11. Design selection  
12. Actual submission & persistence  
13. Freelancer notifications  
14. Reanalysis & saved versions  
15. Functional & visual agreements  
16. Editable & exportable project brief  
17. Mobile responsiveness  
18. Cross-account isolation  
19. Expired, revoked & duplicate token handling  
