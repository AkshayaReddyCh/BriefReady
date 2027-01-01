# BriefReady

**AI-powered multilingual project clarification and expectation alignment for freelancers and clients.**

> *Understand before you build. Agree before you commit.*

**Live Application:** [https://briefready-inky-six.vercel.app](https://briefready-inky-six.vercel.app)  
**Backend API Health:** [https://briefready-backend-csdo.onrender.com/health](https://briefready-backend-csdo.onrender.com/health)  
**Repository:** [https://github.com/AkshayaReddyCh/BriefReady](https://github.com/AkshayaReddyCh/BriefReady)  
**Integrated Release Branch:** `release/stage-8b`  
**Team:** **BELIEVERS**

---

## Problem Statement

Freelance projects rarely fail during coding — they fail during discovery. Clients send brief, informal, or mixed-language messages (for example, *"I need a simple bakery website. Customers can view our menu. No online ordering needed."*), leaving critical details implicit: budget, timeline, content ownership, maintenance, payment intent, and visual style. Freelancers fill in the gaps with assumptions, leading to scope creep, rework, and mismatched expectations.

## Solution

**BriefReady** turns informal client requests into **structured, evidence-grounded, and mutually agreed project briefs** before development begins. Every interpreted requirement links back to exact character-offset quotes from the client's original message, missing decisions become adaptive multilingual questionnaires, proposed flows become interactive walkthroughs, and visual style expectations are aligned separately from functional scope.

---

## Supported User Roles

| Role | Access | Capabilities |
|---|---|---|
| **Guest** | No account required (`HttpOnly` 72-hour session cookie + CSRF token) | Analyze requests, view evidence grounding, explore Play My Project, generate & share temporary projects, transfer work into an account upon sign-up |
| **Freelancer** | Registered account (Email/Password or Google OAuth) | Multi-client dashboard, persistent projects, adaptive questionnaire authoring & translation, secure link publishing, notifications, reanalysis, version comparison, brief export, alignment proposals |
| **Client** | Unauthenticated via opaque shared token link | Select preferred language, answer adaptive conditional questions, explore token-bound Play My Project, choose website design preferences, review & submit responses, approve proposals independently |

---

## Verified Feature Set

- **Evidence-Grounded Requirement Intelligence** — Extracts confirmed facts, explicit exclusions (without excluding parent projects), ambiguities, missing decisions, deliverables, and non-approved suggestions with exact Unicode character-offset citations.
- **Deterministic Discovery & Transparent Metrics** — Versioned applicability rules paired with live AI extraction and explicit readiness formulas (`clarity`, `completeness`, `questionnaire_coverage`, `scope_confidence`, `project_readiness`).
- **Adaptive Multilingual Questionnaires (`en`, `te`, `hi`, `mr`, `kn`)** — Grouped by priority, supporting conditional follow-up logic, `Other`, and `Not sure yet`, translated dynamically via `/api/v1/questionnaires/translate` while preserving canonical IDs and original evidence quotes.
- **Secure No-Login Client Portal** — Unified 4-chapter client link (`1. Your needs → 2. How it works → 3. Look and feel → 4. Review & submit`) backed by hashed opaque tokens, expiration, revocation, and duplicate-submission protection.
- **Play My Project (Interactive Walkthrough)** — React Flow + Dagre interactive product journey showing confirmed flows, decision blockers, and dashed `What-if` branches, including read-only client access via `POST /api/v1/portal/play`.
- **Design Alignment Studio** — 7 canonical curated website references (`quiet-form`, `city-pulse`, `neighbourhood`, `maison`, `care-desk`, `studio-index`, `workroom`) with desktop/mobile previews, photorealistic editorial hero photography, preference submission, and revision-gated approvals kept strictly separate from functional scope.
- **Two-Sided Expectation Alignment** — Blind independent submission before reveal, mismatch detection, single-party approval never treated as mutual approval, and automatic approval invalidation on revision.
- **Reanalysis, Version History & Structured Brief** — Review updated client responses, trigger AI reanalysis, compare versions before/after, and edit or export the structured project brief.
- **Client & Project Management** — Multi-client dashboard (`Overview | Projects | Notifications | Profile`), persistent notifications, and guest-to-account project transfer.

### Signature Innovations

1. **Multilingual Requirement Intelligence** — Understands regional and mixed-language inputs while keeping exact evidence quotes untouched.
2. **Play My Project** — Interactive, non-technical visual walkthrough with blocker pauses and `What-if` branch exploration.
3. **Design Alignment Studio** — Visual reference selection and approval workflow separate from functional scope.
4. **Two-Sided Expectation Alignment** — Blind interpretation comparison and independent mutual sign-off with revision invalidation.

---

## Product Workflow

```mermaid
flowchart LR
    A["Client Request\n(Any Language)"] --> B["Understand\nEvidence-Grounded Analysis"]
    B --> C["Clarify\nAdaptive 5-Language Questions"]
    C --> D["Client Portal\n(No Login, Opaque Token)"]
    D --> E["Play My Project &\nDesign Preferences"]
    E --> F["Reanalysis &\nVersion Comparison"]
    F --> G["Design & Agreement\nTwo-Sided Approval"]
    G --> H["Structured Project Brief\n(Editable & Exportable)"]
```

---

## System Architecture

```mermaid
flowchart TB
    U["Browser\n(Guest / Freelancer / Client)"] --> V["Vercel Hosting\nReact 19 + TypeScript + Vite\nSPA Fallback & /api/* Proxy"]
    V -- "Same-origin /api/*\n(HttpOnly, Secure, SameSite=Lax + CSRF)" --> R["Render Docker Service\nFastAPI + Python 3.12 + uv"]
    R --> G["Gemini API\n(Structured Extraction & Translation)"]
    R --> S["Supabase PostgreSQL\n29 RLS-Enabled Tables\n9 Deployed Migrations"]
    V -- "Supabase Auth PKCE" --> SA["Supabase Auth\nEmail/Password + Google OAuth"]
    R --> M["SMTP (Implicit TLS :465)\nClient Invitations & Recovery"]
```

---

## Technology Stack

- **Frontend:** React, TypeScript (strict), Vite, Tailwind CSS, Motion, React Flow (`@xyflow/react`), Dagre (`@dagrejs/dagre`), Supabase JS, Lucide React, Vitest, Playwright
- **Backend:** Python 3.12, `uv`, FastAPI, Uvicorn, Pydantic v2, Pydantic Settings, HTTPX, NetworkX, Google Gen AI SDK (`google-genai`), Supabase Python SDK, PyJWT (`crypto`), pytest
- **Database & Auth:** Supabase PostgreSQL (9 migrations, 29 RLS-enabled public tables), Supabase Auth (Email/Password + Google OAuth), SMTP (`SMTP_SSL`)
- **Hosting:** Vercel (Frontend + same-origin `/api/*` rewrite), Render (Backend Docker web service)

---

## Repository Structure

```text
BriefReady/
├── frontend/                  # React + TypeScript + Vite app (incl. vercel.json)
│   └── src/
│       ├── assets/            # Illustrations & photorealistic reference hero images
│       ├── features/          # About, Analysis, Auth, Client Portal, Dashboard, Design Studio, Projects, Studio
│       ├── i18n/              # 5-language I18nContext (en, te, hi, mr, kn)
│       └── services/          # API, auth & workflow clients
├── backend/                   # FastAPI + Python 3.12 + uv service (incl. Dockerfile)
│   ├── app/
│   │   ├── api/v1/            # auth, projects, sharing, alignment, design, history, google, analysis
│   │   ├── core/              # config, security, limits, exceptions, logging
│   │   ├── database/          # Supabase gateway & repositories
│   │   ├── intelligence/      # extraction, verification, discovery, resolution, workflow, i18n
│   │   ├── knowledge_base/    # versioned discovery rules & design.v1.json catalogue
│   │   └── services/          # analysis, clarifications, design, journey, portal
│   └── tests/                 # pytest suite (137 passed, 6 gated skips)
├── supabase/migrations/       # 9 versioned, deployed PostgreSQL migrations
├── docs/                      # Architecture, API contracts, verification reports & screenshots
├── .github/workflows/ci.yml   # GitHub Actions (backend-checks & frontend-checks)
└── render.yaml                # Render Docker blueprint (free tier)
```

---

## Application Screenshots

| Landing Page | About Story |
|---|---|
| ![BriefReady Landing Page](docs/stage7b/01-landing.png) | ![BriefReady About Story](docs/about-redesign/about-opening-1440.png) |

| Understand (Bento Studio) | Clarify (Adaptive Questionnaire) |
|---|---|
| ![Understand Workspace](docs/redesign-v2/after/01-understand-1440.png) | ![Clarify Questionnaire](docs/redesign-v2/after/03-clarify-1440.png) |

| Play My Project (Client Portal) | Design Alignment Studio |
|---|---|
| ![Play My Project](docs/redesign-v2/portal/02-portal-play-1440.png) | ![Design Alignment Studio](docs/final-polish/design-gallery-real-photos.png) |

| Structured Brief | Mobile Responsive (390px) |
|---|---|
| ![Structured Project Brief](docs/redesign-v2/after/05-brief-1440.png) | ![Mobile Understand View](docs/redesign-v2/after/06-understand-390.png) |

---

## Local Setup

### Prerequisites
- Node.js 22+ & npm
- Python 3.12 & `uv`
- Supabase project, Gemini API key, and SMTP credentials (never commit `.env` files)

### 1. Environment Files
```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

### 2. Backend (`http://127.0.0.1:8000`)
```powershell
cd backend
uv sync --python 3.12
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 3. Frontend (`http://localhost:5173`)
```powershell
cd frontend
npm install
npm run dev
```

---

## Environment Variables (Names Only — Never Commit Secrets)

### Backend (`backend/.env` / Render Dashboard)
| Variable | Purpose |
|---|---|
| `APP_ENV` | `development` locally, `production` when deployed (enforces HTTPS origins & `Secure` cookies) |
| `APP_ORIGIN` | Public frontend origin used in generated client links |
| `ALLOWED_ORIGINS` | Comma-separated exact allowed CORS origins |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase public/publishable key |
| `SUPABASE_SECRET_KEY` | Server-only Supabase secret key |
| `GEMINI_API_KEY` | Server-only AI extraction/translation API key |
| `GEMINI_MODEL` | Model identifier (default `gemini-3.5-flash-lite`) |
| `GUEST_TTL_HOURS` | Guest session lifetime (configured to `72`) |
| `SMTP_HOST` / `SMTP_PORT` | Outbound SMTP host and implicit TLS port (`465`) |
| `SMTP_SENDER` / `SMTP_USERNAME` / `SMTP_PASSWORD` | Server-only sender credentials for invitations |

### Frontend (`frontend/.env` / Vercel Dashboard)
| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Leave empty in production to use the same-origin `/api/*` Vercel proxy (`http://localhost:8000` in dev) |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Public Supabase publishable key (never use `SUPABASE_SECRET_KEY`) |

---

## Testing & CI

```powershell
# Backend
cd backend
uv run pytest

# Frontend
cd frontend
npm run typecheck
npm run test
npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs both `backend-checks` and `frontend-checks` on `main`, `backend`, `frontend`, `release/**`, and pull requests targeting `main`.

---

## Deployment

- **Frontend (Vercel):** Root Directory `frontend`, Vite preset, build command `npm run build`, output directory `dist`. `frontend/vercel.json` proxies `/api/*` same-origin to Render before applying SPA fallback routing.
- **Backend (Render):** Docker runtime (`backend/Dockerfile`), blueprint `render.yaml`, health check `/health`.
- **Database (Supabase):** 9 migrations in `supabase/migrations/` are already deployed; do **not** replay them against an existing database.

See [docs/stage-8b-deployment-plan.md](docs/stage-8b-deployment-plan.md) for full deployment and origin configuration details.

---

## Known Limitations & Future Scope

- **Google OAuth Audience:** Project `briefready-519510` remains in `Testing` mode until promoted to `In Production` in Google Cloud Console (email/password authentication and guest sessions work for all users).
- **5-Language Static Coverage:** Workspace chrome, Dashboard, and dynamic questionnaires support English, Telugu, Hindi, Marathi, and Kannada; the frozen landing page and About visual story remain primarily English.
- **Render Free Tier Cold Start:** Backend free-tier instances sleep after inactivity (~30–50s wake-up on the first request).
- **Gmail SMTP Quota:** Personal Gmail SMTP (~500 emails/day) is used for demo invitations; a verified-domain transactional provider (e.g., Resend, Brevo, Postmark) is recommended for high-volume production.
- **Implicit Contradictions & Bundle Size:** Subtle phrasing (such as mentioning payment alongside excluded online ordering) is intentionally surfaced for clarification rather than forced into a hard contradiction; main Vite bundle (`826.18 kB` gzipped `252.24 kB`) could be further code-split post-hackathon.

---

## Team BELIEVERS

- **Akshaya Reddy Cheguri** (`@AkshayaReddyCh`) — Backend, database, AI integration, and system development
- **Vaishnavi Pottabatthula** (`@VaishnaviPottabathula`) — Frontend, user experience, documentation, and product testing

*Built for **MEETANDHACK**. AI-assisted development tools were used alongside human engineering oversight, contract design, and automated/live verification.*
