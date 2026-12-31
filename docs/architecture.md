# BriefReady — System Architecture (Planned)

> **Status**: Phase 1 skeleton established. Core domain services, database schema, and AI pipelines will be implemented in Phase 2+.

## High-Level Architecture

```text
[ React + Vite + TS Frontend (:5173) ]
        │  REST/JSON (CORS allowlisted)
        ▼
[ FastAPI + Python 3.12 Backend (:8000) ]
   ├── API Layer (app/api/v1, app/api/routes)
   ├── Core (app/core: settings, logging, security, error handlers)
   ├── Intelligence Pipeline (app/intelligence/* -> google-genai)
   ├── Knowledge Base (app/knowledge_base/domains, rules)
   ├── Graph & Change Algorithms (app/algorithms -> NetworkX)
   └── Persistence Adapter (app/database -> Supabase SDK)
        │
        ▼
[ Supabase (Postgres + Auth + RLS) ]
```

## Frontend Architecture (`frontend/src/`)

- `features/*`: Self-contained domain modules (`landing`, `authentication`, `analysis`, `evidence`, `questionnaire`, `client-portal`, `dashboard`, `projects`, `visualisation`, `alignment`, `metrics`, `versions`).
- `components/ui`, `common`, `layout`: Shared UI primitives (shadcn/ui + Radix) and layout shells.
- `services/`: Typed API client (`api.ts`) communicating with `VITE_API_BASE_URL` and Supabase client.
- `hooks/`, `types/`, `utils/`, `styles/`: Shared utilities and global Tailwind CSS.

## Backend Architecture (`backend/app/`)

- `main.py`: FastAPI application factory, CORS middleware, structured exception handlers, `/health`, and versioned API router.
- `core/`: `config.py` (Pydantic Settings), `logging.py` (sanitized logging), `exceptions.py`.
- `intelligence/`: Modular AI stages (`extraction`, `classification`, `verification`, `normalisation`, `questionnaire`, `alignment`).
- `knowledge_base/`: Deterministic domain rules and completeness templates.
- `algorithms/`: NetworkX dependency graph and diagram layout helpers.
- `database/`: Supabase client wrapper and repository layer.

## Multi-Developer Workspace Topology

- `D:\MEETANDHACK\BriefReady-Akshaya` -> `backend` branch (Akshaya)
- `D:\MEETANDHACK\BriefReady-Vaishnavi` -> `frontend` branch (Vaishnavi)
- Synchronized via GitHub `main` using Pull Requests.
