# BriefReady

**BriefReady** is an AI-assisted, evidence-backed requirement engineering and client alignment platform built by **Team BELIEVERS**.

## Team

- **Akshaya Reddy Cheguri** (`AkshayaReddyCh`) — Backend & AI Intelligence
- **Vaishnavi Pottabathula** (`VaishnaviPottabathula`) — Frontend & UX

## Technology Stack

- **Frontend**: React, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui, Radix UI, Lucide React, Motion, React Router, TanStack Query, React Hook Form, Zod, React Flow (`@xyflow/react`), Dagre (`@dagrejs/dagre`), Supabase JS, Vitest, Playwright
- **Backend**: Python 3.12, `uv`, FastAPI, Uvicorn, Pydantic v2, Pydantic Settings, HTTPX, NetworkX, Google Gen AI SDK (`google-genai`), Supabase Python SDK, PyJWT (`crypto`), pytest
- **Database / Auth**: Supabase (`supabase/migrations/`, `supabase/seed/`)

## Repository Structure

```text
BriefReady/
├── frontend/          # React + TypeScript + Vite application
├── backend/           # FastAPI + Python 3.12 + uv API & intelligence engine
├── supabase/          # Database migrations and seed data
├── docs/              # Architecture, API contract, decisions, feature tracker
├── tests/             # End-to-end tests and shared fixtures
├── .github/workflows/ # CI automation
├── PROJECT_CONTEXT.md # Authoritative product specification
├── AGENTS.md          # Codex / autonomous agent instructions
├── GEMINI.md          # Gemini / Antigravity agent instructions
└── PROGRESS.md        # Live development progress and handoff notes
```

## Windows Setup Instructions

### Prerequisites

- Git & Git Credential Manager
- Node.js (v20+ / v24+) & npm
- `uv` (with Python 3.12)

### 1. Environment Variables

Copy the example files (do **not** commit real `.env` files):

```powershell
Copy-Item frontend/.env.example frontend/.env
Copy-Item backend/.env.example backend/.env
```

### 2. Backend Setup

```powershell
cd backend
uv sync --python 3.12
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API docs: `http://localhost:8000/docs`
Health check: `http://localhost:8000/health`

### 3. Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

Frontend dev server: `http://localhost:5173`

## Testing Instructions

- **Backend**:
  ```powershell
  cd backend
  uv run pytest
  ```
- **Frontend**:
  ```powershell
  cd frontend
  npm run test
  npx tsc --noEmit
  npm run build
  ```

## Production Deployment

BriefReady is configured for a free-tier, HTTPS deployment using:
- **Frontend:** Vercel (`frontend/vercel.json` SPA fallback; Vite build `npm run build` → `dist/`)
- **Backend:** Render / Railway / Cloud Run (`backend/Dockerfile` + `render.yaml` blueprint, health check `/health`)
- **Database / Auth:** Existing Supabase project (`supabase/migrations/` — 9 migrations deployed; do **not** replay)

Required environment variables (set in hosting dashboard, never committed):
- **Backend:** `APP_ENV=production`, `APP_ORIGIN`, `ALLOWED_ORIGINS`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GUEST_TTL_HOURS=72`, `SMTP_HOST`, `SMTP_PORT=465`, `SMTP_SENDER`, `SMTP_USERNAME`, `SMTP_PASSWORD`
- **Frontend:** `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`

See [docs/stage-8b-deployment-plan.md](docs/stage-8b-deployment-plan.md) for the full Git integration plan, cookie/CORS topology notes, Google OAuth production checklist, and public-URL verification matrix.

## Current Implementation Status

- **Stage 8A Complete (Core Technical Verification Passed):** Full AI requirement intelligence, 9 Supabase migrations (29 RLS-enabled tables), authentication (email/password + Google OAuth + SMTP recovery), guest sessions, adaptive 5-language questionnaires, secure client sharing, Play My Project (`POST /api/v1/portal/play`), Design Alignment Studio, two-sided expectation alignment, and frozen frontend UI.
- **Stage 8B In Progress (Integration & Deployment Prep):** Safe Git integration plan, `backend/Dockerfile`, `render.yaml`, and `frontend/vercel.json` prepared; awaiting user approval for Git pushes, hosting login, and Google OAuth audience promotion.

## Hackathon Disclosure

Developed by **Team BELIEVERS** for hackathon evaluation. AI-assisted coding agents (Antigravity / Gemini and Codex) are used alongside human engineering oversight, with all architecture, contracts, and test validations documented in-repo.



