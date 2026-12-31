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

## Current Implementation Status

- **Phase 1 Complete / In Progress**: Monorepo structure, documentation, frontend & backend skeletons, testing setup, CI workflow, and dual-developer workspaces (`BriefReady-Akshaya` on `backend`, `BriefReady-Vaishnavi` on `frontend`).
- Application features (AI analysis, Supabase schema, auth, client portal, diagrams) are scheduled for Phase 2+ and are not yet implemented.

## Hackathon Disclosure

Developed by **Team BELIEVERS** for hackathon evaluation. AI-assisted coding agents (Antigravity / Gemini and Codex) are used alongside human engineering oversight, with all architecture, contracts, and test validations documented in-repo.
