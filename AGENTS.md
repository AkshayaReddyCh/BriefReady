# AGENTS.md — Instructions for Codex and Autonomous Agents

This file defines mandatory operating rules for every coding agent working in the `BriefReady` repository.

## Mandatory Pre-Work Checklist

Before modifying any file or writing code, every agent MUST read:

1. `PROJECT_CONTEXT.md` — authoritative product specification, design direction, and judging criteria.
2. `PROGRESS.md` — current development phase, completed work, test results, and blockers.
3. `docs/feature-tracker.md` — all agreed features, IDs, dependencies, and status values.
4. `docs/architecture.md` — planned system and workspace architecture.
5. `docs/api-contract.md` — implemented vs. planned API endpoints and schemas.
6. `docs/decisions.md` — architectural decision records (ADRs).
7. `docs/agent-handoff.md` — latest handoff state, active branches, and next recommended task.

Before editing, also:
- Run `git status`, `git branch -a`, and `git fetch origin` to confirm which workspace you are in (`BriefReady-Akshaya` vs `BriefReady-Vaishnavi`).
- Inspect existing work and preserve other agents' and teammates' uncommitted or committed changes.

## Architecture & Scope Discipline

- Follow the agreed monorepo architecture (`frontend/`, `backend/`, `supabase/`, `docs/`, `tests/`).
- Do not silently remove agreed features or change the selected technology stack without documenting a genuine technical reason in `docs/decisions.md`.
- Maintain backward-compatible API contracts or coordinate changes via `docs/api-contract.md`.
- Avoid conflicting edits to shared contracts when working in separate frontend/backend branches.

## Execution & Verification

- Execute authorised terminal commands independently (do not ask the user to run routine commands manually).
- Run relevant tests (`vitest`, `pytest`, TypeScript checks, production build) after making changes.
- Never claim incomplete functionality is complete.
- Never report tests as passing unless they were actually executed after your final edit and passed.

## Git & Multi-Developer Rules

- Two independent local clones exist on the same Windows laptop:
  - `D:\MEETANDHACK\BriefReady-Akshaya` (branch `backend`, owner `AkshayaReddyCh`)
  - `D:\MEETANDHACK\BriefReady-Vaishnavi` (branch `frontend`, collaborator `VaishnaviPottabathula`)
- Respect repository-local Git identity (`git config --local`). Never modify global Git credentials or remove credentials belonging to other accounts.
- Never force-push (`git push --force`) or delete existing remote history.
- Do not automatically merge unfinished feature branches into `main`; use pull requests to merge `frontend` and `backend` into `main`.
- Always fetch remote updates (`git fetch origin`) before starting new work.

## Security & Privacy

- Never commit `.env` files, API keys, Supabase secret keys, Gemini API keys, tokens, or personal credentials.
- Never expose backend secret credentials (`SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`) to `frontend/`.
- Never fabricate test results, database connections, or AI outputs.

## Post-Task Updates

After completing any meaningful implementation or documentation task:
1. Update `PROGRESS.md` with completed items, test results, and unresolved issues.
2. Update `docs/agent-handoff.md` with current state, active branches, and next recommended task.
3. Update `docs/feature-tracker.md` statuses accurately (`NOT_STARTED`, `IN_PROGRESS`, `IMPLEMENTED`, `TESTED`, `BLOCKED`, `FUTURE_SCOPE`).
4. Record any architectural decisions in `docs/decisions.md`.
