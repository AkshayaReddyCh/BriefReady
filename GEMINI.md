# GEMINI.md — Instructions for Gemini and Antigravity Agents

This file mirrors `AGENTS.md` for Gemini and Antigravity-based agent sessions. All product specifications live in `PROJECT_CONTEXT.md` (single source of truth).

## Mandatory Session Startup

Before implementing or modifying any code, every agent MUST read:

1. `PROJECT_CONTEXT.md` — authoritative product specification, signature innovations, design direction, and judging criteria.
2. `PROGRESS.md` — current phase, test status, and blockers.
3. `docs/feature-tracker.md` — feature IDs, priorities, and statuses.
4. `docs/architecture.md` — system and workspace architecture.
5. `docs/api-contract.md` — implemented vs. planned API endpoints.
6. `docs/decisions.md` — architectural decision records.
7. `docs/agent-handoff.md` — latest handoff notes, active branches, and next recommended task.

Also check `git status`, `git branch`, and `git fetch origin` to confirm workspace and branch state.

## Working Rules

- Preserve existing work from both `BriefReady-Akshaya` (`backend` branch) and `BriefReady-Vaishnavi` (`frontend` branch).
- Do not duplicate or fork product specifications outside `PROJECT_CONTEXT.md`.
- Execute authorised commands directly on Windows PowerShell without asking the user to run them manually.
- Validate changes with `pytest`, `vitest`, `tsc`, and `npm run build` as applicable before reporting success.
- Never commit secrets, `.env` files, or generated dependencies (`node_modules/`, `.venv/`).
- Never claim unimplemented features are complete or mark folders as `IMPLEMENTED` in `docs/feature-tracker.md`.
- Update `PROGRESS.md`, `docs/agent-handoff.md`, and `docs/feature-tracker.md` at the end of every meaningful task.
