# BriefReady — Architectural Decision Records (ADRs)

## ADR-001: Single Monorepo with Separate Frontend & Backend Workspaces
- **Decision**: Maintain `frontend/`, `backend/`, `supabase/`, `docs/`, and `tests/` in one Git repository (`BriefReady`), with two independent local clones (`BriefReady-Akshaya` on `backend`, `BriefReady-Vaishnavi` on `frontend`).
- **Reasoning**: Keeps shared contracts (`docs/api-contract.md`, `PROJECT_CONTEXT.md`) synchronized in one repo while allowing both developers to work concurrently on the same Windows machine with separate Git identities and branches.

## ADR-002: Python 3.12 + `uv` for Backend Dependency Management
- **Decision**: Use `uv` with `pyproject.toml`, `uv.lock`, and `backend/.venv` pinned to Python 3.12.
- **Reasoning**: Fast deterministic dependency resolution, isolated virtual environments without polluting global Python, and clean CI reproducibility.

## ADR-003: FastAPI + Pydantic v2 + Explicit CORS Allowlist
- **Decision**: Build the API on FastAPI with Pydantic Settings and explicit `ALLOWED_ORIGINS` CORS configuration.
- **Reasoning**: Native OpenAPI `/docs`, strict request/response validation, async support for `google-genai` and `httpx`, and secure origin control.

## ADR-004: React + TypeScript (Strict) + Vite + Tailwind + shadcn/ui
- **Decision**: Use Vite + React + strict TypeScript with Tailwind CSS, Radix UI / shadcn/ui, TanStack Query, React Flow, and Dagre.
- **Reasoning**: Fast HMR, type safety across API contracts, accessible UI primitives, and native graph layout support for Play My Project diagrams.

## ADR-005: Phase 1 Credential-Free Startup
- **Decision**: Allow the backend to start cleanly and serve `/health` without requiring live `SUPABASE_*` or `GEMINI_API_KEY` values in Phase 1.
- **Reasoning**: Enables immediate local connectivity testing and CI validation before database/AI integrations are wired in Phase 2+.
