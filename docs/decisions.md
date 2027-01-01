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

## ADR-006 · Live guest analysis

Use the Stage 3A contract from the backend workspace. Validate the source and Gemini mode before showing an analysis. The backend owns metric scores and classification. Keep cancellation and stale result guards in the request form. Share rendering components with the development demo while isolating its local scoring, question generation and storage.

## Stage 4C authentication

The live UI uses localhost on both ports for same-site cookies. Supabase JS owns persistent sessions and email PKCE. FastAPI owns Google PKCE. Each callback is consumed once and account changes remount the workspace to isolate drafts.

## Stage 5A · 2027-01-01

Keep presentation data separate from canonical questions, source evidence and playback. Use explicit localization for interface text and validate dynamic translations by numeric identifiers, preserved quantities and target script. Retry failed items without deleting foreign characters. Hindi and Marathi share Devanagari, so script validation alone cannot establish linguistic quality. Link language is a display preference and grants no access.

Migration 20270101083116_project_workflows is already deployed. Local project_write locks the share link for revocation before guest and project locks. No remote SQL was applied.
