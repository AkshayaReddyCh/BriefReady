<div align="center">

# BriefReady

**Evidence-Grounded Requirement Intelligence & Expectation Alignment Platform**

*Understand before you build. Agree before you commit.*

[![CI](https://github.com/AkshayaReddyCh/BriefReady/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/AkshayaReddyCh/BriefReady/actions/workflows/ci.yml)
[![Live App](https://img.shields.io/badge/Live%20App-briefready--inky--six.vercel.app-5c3a21?style=flat)](https://briefready-inky-six.vercel.app)
[![Backend](https://img.shields.io/badge/API-FastAPI%20%7C%20Render-009688?style=flat)](https://briefready-backend-csdo.onrender.com/health)
[![Database](https://img.shields.io/badge/Database-Supabase%20PostgreSQL%20%7C%20RLS-3ECF8E?style=flat)](https://supabase.com)
[![Frontend](https://img.shields.io/badge/Frontend-React%20%7C%20TypeScript%20%7C%20Vite-61DAFB?style=flat)](https://vite.dev)

[**Live Application**](https://briefready-inky-six.vercel.app) · [**API Health**](https://briefready-backend-csdo.onrender.com/health) · [**Architecture**](#system-architecture) · [**API Surface**](#api-surface) · [**Local Setup**](#local-development)

</div>

---

## Executive Summary

Software delivery failures rarely originate in implementation — they originate in **ambiguous, unverified discovery**. Informal client requests arrive across fragmented messages and multiple languages, conflating confirmed requirements, implicit assumptions, exclusions, and subjective aesthetic expectations.

**BriefReady** is a full-stack requirement engineering and alignment platform that converts informal client requests into **structured, evidence-cited, versioned, and mutually approved project briefs** before development begins.

It separates four concerns that conventional briefs collapse together:
1. **What is actually requested** — exact Unicode character-offset evidence grounding with strict separation between confirmed facts, explicit exclusions, ambiguities, missing decisions, and non-approved suggestions.
2. **What still needs clarification** — versioned, deterministic applicability rules combined with adaptive, conditional questionnaires translated across **English, Telugu, Hindi, Marathi, and Kannada**.
3. **How the product will behave** — an interactive, graph-backed walkthrough (**Play My Project**) exposing decision blockers and `What-if` branches to both freelancers and unauthenticated clients.
4. **How the product should look & what both parties signed off on** — a **Design Alignment Studio** and **two-sided expectation alignment engine** with blind independent submission, mismatch detection, and revision-gated mutual approval.

---

## System Architecture

```mermaid
flowchart TB
    subgraph ClientLayer["Client Tier (Browser)"]
        U["Guest / Freelancer / Client"]
    end

    subgraph Edge["Vercel Edge & Static Hosting"]
        SPA["React 19 + TypeScript (Strict) + Vite\nSPA Fallback & Same-Origin Rewrite"]
        PROXY["/api/* Reverse Proxy\n(Same-Site First-Party Cookies)"]
    end

    subgraph API["Render Docker Service (Python 3.12 + uv)"]
        FAST["FastAPI + Pydantic v2 + Uvicorn"]
        ENG["Requirement Intelligence Engine\n• Structured Extraction\n• Unicode Evidence Verification\n• Versioned Discovery Rules (v1/v2)\n• NetworkX Dependency Resolution\n• Readiness Scoring Formulas"]
        AUTH["Security & Access Layer\n• Supabase JWKS / JWT Verification\n• HttpOnly 72h Guest Sessions\n• Double-Submit CSRF Guard\n• SHA-256 Opaque Token Hashing"]
    end

    subgraph Data["Managed Infrastructure"]
        PG["Supabase PostgreSQL\n29 Tables · 9 Migrations · Full RLS"]
        SA["Supabase Auth\nEmail/Password · Google OAuth (PKCE)"]
        LLM["Gemini API\nStructured JSON Extraction & Translation"]
        SMTP["SMTP over Implicit TLS (:465)\nInvitations & Auth Recovery"]
    end

    U --> SPA
    SPA -- "HTTPS Same-Origin /api/*" --> PROXY
    PROXY --> FAST
    FAST --> AUTH
    FAST --> ENG
    ENG --> LLM
    FAST --> PG
    SPA -- "PKCE OAuth / Auth" --> SA
    FAST --> SMTP
```

---

## Core Engineering Capabilities

### 1. Evidence-Grounded Intelligence Pipeline
- **Hybrid Extraction + Deterministic Rules:** Structured LLM extraction enriches semantic understanding while versioned applicability rules (`backend/app/knowledge_base/domains/discovery.v2.json`) stabilize discovered dimensions across repeated runs.
- **Exact Evidence Verification (`backend/app/intelligence/verification/evidence.py`):** Every extracted quote is validated against exact Unicode start/end character offsets in the source string; ungrounded claims are rejected or downgraded.
- **Assumption Firewall:** Exploratory suggestions are isolated from confirmed scope and never promoted to approved requirements automatically.
- **Requirement-Level Polarity & Negation Scope:** Feature exclusions (e.g., *"no online ordering"*) are scoped strictly to the target requirement without excluding the parent project.
- **Explainable Readiness Scoring:** Every analysis computes explicit, auditable formulas for `clarity`, `completeness`, `questionnaire_coverage`, `scope_confidence`, and `project_readiness`, gating `ready_for_development` on blocking decisions.

### 2. Adaptive Multilingual Questionnaires (`en`, `te`, `hi`, `mr`, `kn`)
- Grouped by decision priority (`Essential`, `Contextual`, `Optional`) with conditional follow-up branching (`when: { id, value }`).
- Supports `radio`, `checkbox`, `select`, `text`, `long`, `date`, `number`, plus canonical `Other` and `Not sure yet` selections.
- Dynamic translation via `POST /api/v1/questionnaires/translate` translates questions, categories, helper descriptions, and option labels while preserving **canonical IDs**, **branching logic**, and **untranslated original evidence quotes**.

### 3. Secure No-Login Client Portal & Token-Bound Playback
- Unified 4-chapter client workflow accessible via compact opaque-token links:
  `1. Your needs` → `2. How it works` → `3. Look and feel` → `4. Review & submit`
- **Security Controls:** Tokens are stored as cryptographic digests (`token_digest`), scoped to a single snapshot, enforced against expiration, revocation, and duplicate submissions (`410 Gone`).
- **Token-Bound Read-Only Playback (`POST /api/v1/portal/play`):** Serves the interactive React Flow + Dagre journey graph to unauthenticated clients without exposing internal owner metadata or draft state.

### 4. Design Alignment Studio
- Curated catalogue of **7 canonical website references** (`quiet-form`, `city-pulse`, `neighbourhood`, `maison`, `care-desk`, `studio-index`, `workroom`) backed by `backend/app/knowledge_base/design.v1.json`.
- Desktop and mobile reference previews with bundled editorial photography, independent client preference submission before functional questionnaire closure, and revision-gated freelancer proposals.
- Functional agreement and visual agreement remain strictly decoupled.

### 5. Two-Sided Expectation Alignment & Versioning
- **Blind Independent Capture:** Client and freelancer interpretations remain isolated until both parties submit.
- **Non-Transitive Approvals:** Single-party acceptance never constitutes mutual agreement.
- **Revision Invalidation:** Any edit to an agreed scope or visual proposal increments the revision and invalidates prior approvals; superseded links reject mutations with `409 Conflict`.
- **Auditable Version History:** Saved project versions support structured before-and-after requirement comparisons, notification routing, and editable/exportable briefs (`Copy Brief` / `Print / Save PDF`).

---

## Security & Data Model

- **Database:** Supabase PostgreSQL with **9 versioned migrations** (`supabase/migrations/`) and **29 RLS-enabled public tables** enforcing strict owner and tenant isolation.
- **Authentication:** Modern Supabase Auth (Email/Password with verification, password recovery, and Google OAuth PKCE). Backend verifies JWTs before executing owner-scoped database queries (`app/core/security.py`).
- **Guest Isolation:** Ephemeral sessions use `HttpOnly`, `Secure` (production), `SameSite=Lax` cookies with a **72-hour TTL** and double-submit CSRF header validation on state-changing requests.
- **Same-Origin Production Topology:** Vercel rewrites `/api/:path*` to Render before SPA fallback routing, allowing production clients to call relative `/api/v1/...` paths with zero cross-origin cookie exposure.
- **Fail-Fast Origin Validation:** `Settings.production_origins` enforces exact `https://` origins (rejecting `localhost`, wildcards, paths, queries, and fragments) whenever `APP_ENV=production`.
- **Credential Hygiene:** Server-only secrets (`SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `SMTP_PASSWORD`) never enter the frontend bundle or Git history.

---

## API Surface

| Domain | Key Endpoints | Auth / Access |
|---|---|---|
| **Health & Readiness** | `GET /health`, `GET /api/v1/status`, `GET /api/v1/db/ready` | Public |
| **Authentication & Guest** | `GET /api/v1/auth/me`, `GET/PATCH /api/v1/profile`, `POST/GET/DELETE /api/v1/auth/guest` | JWT / Guest Cookie + CSRF |
| **Analysis Engine** | `POST /api/v1/analysis?mode=gemini\|rules` | Public / Guest / JWT |
| **Clients & Projects** | `GET/POST /api/v1/clients`, `GET/POST/PATCH /api/v1/projects/{id}`, dashboard & notifications | JWT / Owner-scoped Guest |
| **Questionnaires & Sharing** | `POST /api/v1/questionnaires/translate`, publish/revoke share links | Owner |
| **Client Portal & Playback** | `POST /api/v1/portal/play`, portal fetch & submission endpoints | Opaque Token |
| **Design Alignment Studio** | `GET /api/v1/design/references`, offer, preferences, propose, approve | Owner / Opaque Token |
| **History & Alignment** | Version snapshots, diffs, blind interpretations, proposals, approvals | Owner / Opaque Token |

Interactive OpenAPI documentation is available locally at `http://127.0.0.1:8000/docs`.

---

## Interface Gallery

| Landing Experience | Visual Story (`#about`) |
|---|---|
| ![BriefReady Landing Page](docs/stage7b/01-landing.png) | ![BriefReady About Story](docs/about-redesign/about-opening-1440.png) |

| Understand (Evidence-Grounded Bento Studio) | Clarify (Adaptive Multilingual Questionnaire) |
|---|---|
| ![Understand Workspace](docs/redesign-v2/after/01-understand-1440.png) | ![Clarify Questionnaire](docs/redesign-v2/after/03-clarify-1440.png) |

| Play My Project (Interactive Journey) | Design Alignment Studio |
|---|---|
| ![Play My Project](docs/redesign-v2/portal/02-portal-play-1440.png) | ![Design Alignment Studio](docs/final-polish/design-gallery-real-photos.png) |

| Structured Project Brief | Mobile Viewport (`390px`) |
|---|---|
| ![Structured Project Brief](docs/redesign-v2/after/05-brief-1440.png) | ![Mobile Understand View](docs/redesign-v2/after/06-understand-390.png) |

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React, TypeScript (strict), Vite 6, Tailwind CSS 4, Motion, React Flow (`@xyflow/react`), Dagre (`@dagrejs/dagre`), Supabase JS, Lucide React |
| **Backend** | Python 3.12, `uv`, FastAPI, Uvicorn, Pydantic v2, Pydantic Settings, HTTPX, NetworkX, Google Gen AI SDK (`google-genai`), Supabase Python SDK, PyJWT (`crypto`) |
| **Database & Auth** | Supabase PostgreSQL (29 RLS-enabled tables, 9 migrations), Supabase Auth (PKCE), SMTP over implicit TLS (`:465`) |
| **Testing & CI** | pytest, Vitest, Testing Library, Playwright, TypeScript strict check (`tsc --noEmit`), GitHub Actions |
| **Deployment** | Vercel (Frontend + `/api/*` rewrite), Render (Docker Web Service) |

---

## Repository Structure

```text
BriefReady/
├── frontend/
│   ├── vercel.json                # Same-origin /api/* proxy + SPA fallback
│   └── src/
│       ├── assets/                # Illustrations & bundled editorial hero imagery
│       ├── features/              # about, analysis, authentication, client-portal,
│       │                          # dashboard, design-studio, projects, questionnaire, studio
│       ├── i18n/                  # Persistent 5-language I18nContext
│       ├── services/              # API, auth & workflow clients
│       └── utils/env.ts           # Production same-origin API resolution
├── backend/
│   ├── Dockerfile                 # python:3.12-slim + uv frozen production image
│   ├── pyproject.toml / uv.lock   # Locked Python dependencies
│   ├── app/
│   │   ├── api/v1/                # auth, projects, sharing, design, alignment, history, google, router
│   │   ├── core/                  # config, security, limits, exceptions, logging
│   │   ├── database/              # SupabaseGateway & repositories
│   │   ├── intelligence/          # extraction, verification, discovery, resolution, workflow, i18n
│   │   ├── knowledge_base/        # discovery.v1/v2.json & design.v1.json
│   │   ├── schemas/               # Pydantic v2 contracts
│   │   └── services/              # analysis, clarifications, design, journey, portal
│   └── tests/                     # Unit, contract, security & workflow test suites
├── supabase/migrations/           # 9 deployed PostgreSQL migrations
├── docs/                          # Contracts, architecture notes, verification reports & screenshots
├── .github/workflows/ci.yml       # Automated backend & frontend CI pipeline
└── render.yaml                    # Render Docker service blueprint
```

---

## Local Development

### Prerequisites
- **Node.js** 22+ & `npm`
- **Python** 3.12 & [`uv`](https://docs.astral.sh/uv/)
- Existing Supabase project, Gemini API key, and SMTP credentials

### 1. Configure Environment Files
```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

### 2. Run Backend (`http://127.0.0.1:8000`)
```powershell
cd backend
uv sync --python 3.12
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 3. Run Frontend (`http://localhost:5173`)
```powershell
cd frontend
npm install
npm run dev
```

---

## Environment Variable Reference

> Values are intentionally omitted. Configure production variables in the Render and Vercel dashboards — never commit `.env` files.

### Backend (`backend/.env` / Render)
| Key | Scope | Description |
|---|---|---|
| `APP_ENV` | Public | `development` or `production` (enforces HTTPS origins & `Secure` cookies) |
| `APP_ORIGIN` | Public | Canonical frontend origin used in generated client share links |
| `ALLOWED_ORIGINS` | Public | Comma-separated list of exact allowed CORS origins |
| `SUPABASE_URL` | Public | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Public | Supabase publishable API key |
| `SUPABASE_SECRET_KEY` | **Server-only** | Privileged service key for backend persistence |
| `GEMINI_API_KEY` | **Server-only** | API key for structured extraction and translation |
| `GEMINI_MODEL` | Public | Model identifier (default `gemini-3.5-flash-lite`) |
| `GUEST_TTL_HOURS` | Public | Ephemeral guest session lifetime (`72`) |
| `SMTP_HOST` / `SMTP_PORT` | Public | Outbound mail host & implicit TLS port (`465`) |
| `SMTP_SENDER` / `SMTP_USERNAME` | **Server-only** | Authorized sender address / SMTP account |
| `SMTP_PASSWORD` | **Server-only** | SMTP app password or transactional API key |

### Frontend (`frontend/.env` / Vercel)
| Key | Scope | Description |
|---|---|---|
| `VITE_API_BASE_URL` | Public | Leave empty in production to use the same-origin `/api/*` proxy (`http://localhost:8000` in dev) |
| `VITE_SUPABASE_URL` | Public | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Public | Supabase browser-safe publishable key (never use `SUPABASE_SECRET_KEY`) |

---

## Verification & Quality Gates

```powershell
# Backend test suite (137 passed, 6 environment/cost-gated skips)
cd backend
uv run pytest

# Frontend strict typecheck, unit tests (22 passed) & production build
cd frontend
npm run typecheck
npm run test
npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs both `backend-checks` and `frontend-checks` automatically on `main`, `backend`, `frontend`, `release/**`, and pull requests targeting `main`.

---

## Production Deployment

- **Frontend (Vercel):** Root Directory `frontend`, framework preset `Vite`, build command `npm run build`, output directory `dist`. `frontend/vercel.json` defines the `/api/:path*` rewrite ahead of the SPA fallback so guest cookies remain first-party same-site.
- **Backend (Render):** Docker runtime (`backend/Dockerfile`) defined by `render.yaml`, binding `${PORT:-8000}` with health check `/health`.
- **Database (Supabase):** All 9 migrations in `supabase/migrations/` are deployed and RLS-enabled. Do **not** replay existing migrations against an active database.

For full operational details, see [docs/stage-8b-deployment-plan.md](docs/stage-8b-deployment-plan.md).

---

## Current Operational Notes

- **Render Free Tier Cold Start:** The backend container sleeps after inactivity and takes ~30–50 seconds to wake on the first request.
- **Google OAuth Audience:** External evaluator access depends on promoting the OAuth consent screen (`briefready-519510`) from `Testing` to `In Production` (or adding evaluator emails as test users). Email/password and guest workflows operate without that restriction.
- **Localization Scope:** Workspace chrome, Dashboard, and dynamic questionnaires support English, Telugu, Hindi, Marathi, and Kannada; the landing page and `#about` visual story remain primarily English.
- **Outbound Mail Throughput:** Personal Gmail SMTP is subject to daily sending limits (~500 emails/day); swap to a verified-domain transactional provider for sustained high-volume traffic.
- **Bundle Optimization:** The main Vite chunk (`~826 kB` / `~252 kB` gzipped) can be further code-split with dynamic route imports; `#about` is already lazy-loaded.

---

## Team BELIEVERS

| Member | Role & Ownership |
|---|---|
| **Akshaya Reddy Cheguri** ([@AkshayaReddyCh](https://github.com/AkshayaReddyCh)) | Backend architecture, database design & RLS, AI requirement intelligence, security, API contracts, and deployment |
| **Vaishnavi Pottabatthula** ([@VaishnaviPottabathula](https://github.com/VaishnaviPottabathula)) | Frontend engineering, visual design & UX, Design Alignment Studio, multilingual interface, documentation, and product testing |

*Built by **Team BELIEVERS** for **MEETANDHACK**.*
