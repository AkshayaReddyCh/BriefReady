# GEMINI.md — Instructions for Gemini and Antigravity Agents

This file mirrors `AGENTS.md` for Gemini and Antigravity-based agent sessions. All product specifications live in `PROJECT_CONTEXT.md` (single source of truth).

## Mandatory Session Startup

1. Read `PROJECT_CONTEXT.md` for the authoritative product specification and technical stack.
2. Read `PROGRESS.md` for current phase, test status, blockers, and handoff notes.
3. Read `docs/feature-tracker.md` and `docs/api-contract.md` before building or modifying features.
4. Check `git status`, `git branch`, and `git fetch origin` to confirm workspace and branch state.

## Working Rules

- Preserve existing work from both `BriefReady-Akshaya` (`backend` branch) and `BriefReady-Vaishnavi` (`frontend` branch).
- Do not duplicate or fork product specifications outside `PROJECT_CONTEXT.md`.
- Execute authorised commands directly on Windows PowerShell without asking the user to run them manually.
- Validate changes with `pytest`, `vitest`, `tsc`, and `npm run build` as applicable before reporting success.
- Never commit secrets, `.env` files, or generated dependencies (`node_modules/`, `.venv/`).
- Never claim unimplemented features are complete or mark folders as `IMPLEMENTED` in `docs/feature-tracker.md`.
- Update `PROGRESS.md` and `docs/feature-tracker.md` at the end of every completed task.
