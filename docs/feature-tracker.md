# BriefReady — Feature Tracker

Status values: `NOT_STARTED` | `IN_PROGRESS` | `IMPLEMENTED` | `TESTED` | `BLOCKED` | `FUTURE_SCOPE`

> **Rule**: Never mark a feature as `IMPLEMENTED` simply because its directory exists.

| Feature ID | Feature Name | Description | Module | Priority | Dependencies | Workstream | Impl Status | Test Status | Acceptance Criteria |
|---|---|---|---|---|---|---|---|---|---|
| FR-001 | Monorepo & Dev Environment | Dual-clone Git setup, frontend/backend skeletons, `/health`, CI, docs | `root`, `frontend`, `backend` | P0 | None | Shared | IMPLEMENTED | TESTED | `/health` returns 200, frontend connects without CORS errors, tests & build pass |
| FR-002 | Landing Page | Public product landing page introducing BriefReady | `frontend/features/landing` | P1 | FR-001 | Frontend | NOT_STARTED | NOT_STARTED | Responsive landing page with navigation to auth/guest start |
| FR-003 | Authentication & Guest TTL | Supabase auth + time-limited guest session (`GUEST_TTL_HOURS`) | `frontend/features/authentication`, `backend/app/core` | P0 | FR-001 | Shared | NOT_STARTED | NOT_STARTED | Users can sign in or start guest session; JWT verified on backend |
| FR-004 | Client & Project Management | CRUD for clients and projects in Supabase | `frontend/features/projects`, `backend/app/api` | P0 | FR-003 | Shared | NOT_STARTED | NOT_STARTED | Create, list, view, and update projects & clients |
| FR-005 | Brief Ingestion & Extraction | Upload/paste brief and extract candidate requirements via Gemini | `backend/app/intelligence/extraction`, `frontend/features/analysis` | P0 | FR-004 | Backend | NOT_STARTED | NOT_STARTED | Raw brief parsed into structured requirement items |
| FR-006 | Classification & Normalisation | Categorize and normalize requirements into testable specs | `backend/app/intelligence/classification`, `normalisation` | P0 | FR-005 | Backend | NOT_STARTED | NOT_STARTED | Requirements tagged by type and normalized |
| FR-007 | Evidence Analysis & Highlighting | Link extracted items to exact source text spans for UI highlighting | `backend/app/intelligence/verification`, `frontend/features/evidence` | P0 | FR-005 | Shared | NOT_STARTED | NOT_STARTED | Clicking a requirement highlights supporting source evidence |
| FR-008 | Deterministic Requirement Coverage | Knowledge-base rule evaluation for domain completeness | `backend/app/knowledge_base` | P0 | FR-005 | Backend | NOT_STARTED | NOT_STARTED | Deterministic coverage report generated per domain |
| FR-009 | Assumption Firewall | Quarantine implicit guesses as unconfirmed assumptions | `backend/app/intelligence/verification` | P0 | FR-005 | Backend | NOT_STARTED | NOT_STARTED | Unverified assumptions separated from confirmed requirements |
| FR-010 | Adaptive Questionnaire Generation | Generate prioritized branching questions for gaps/assumptions | `backend/app/intelligence/questionnaire`, `frontend/features/questionnaire` | P0 | FR-008, FR-009 | Shared | NOT_STARTED | NOT_STARTED | Questionnaire generated with conditional branching rules |
| FR-011 | WhatsApp & Gmail Sharing | Share secure client portal link via WhatsApp and Gmail | `frontend/features/questionnaire` | P1 | FR-010 | Frontend | NOT_STARTED | NOT_STARTED | Pre-filled WhatsApp/Gmail share links open with portal URL |
| FR-012 | Secure Link-Based Client Portal | Token-scoped portal for clients to answer questions without login | `frontend/features/client-portal`, `backend/app/api` | P0 | FR-010 | Shared | NOT_STARTED | NOT_STARTED | Client opens link, answers branching questions, submits securely |
| FR-013 | Client Response Processing & Auto-Update | Apply client answers to resolve assumptions and update specs | `backend/app/services`, `frontend/features/questionnaire` | P0 | FR-012 | Shared | NOT_STARTED | NOT_STARTED | Submitting responses updates requirements and resolves gaps |
| FR-014 | Version Management | Immutable project snapshots and version diff history | `frontend/features/versions`, `backend/app/services` | P1 | FR-004, FR-013 | Shared | NOT_STARTED | NOT_STARTED | Version created on analysis/update; diff viewable |
| FR-015 | Requirement Metrics & Dashboard | Readiness score, coverage %, ambiguity/assumption counts | `frontend/features/metrics`, `dashboard` | P1 | FR-008, FR-009 | Shared | NOT_STARTED | NOT_STARTED | Dashboard displays live computed metrics |
| FR-016 | Play My Project & Diagrams | Interactive Activity & Use-Case diagrams via React Flow + Dagre + NetworkX | `frontend/features/visualisation`, `backend/app/algorithms` | P1 | FR-006 | Shared | NOT_STARTED | NOT_STARTED | Interactive graph renders and supports step-through playback |
| FR-017 | Two-Sided Expectation Alignment | Side-by-side agency vs. client expectation comparison | `frontend/features/alignment`, `backend/app/intelligence/alignment` | P1 | FR-013 | Shared | NOT_STARTED | NOT_STARTED | Mismatches highlighted and resolvable |
| FR-018 | Dependency & Change Intelligence | Graph impact analysis when requirements change | `backend/app/algorithms` | P2 | FR-016 | Backend | NOT_STARTED | NOT_STARTED | Editing a requirement lists downstream impacted items |
