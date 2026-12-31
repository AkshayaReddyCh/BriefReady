# BriefReady — Authoritative Project Context

> **Note for Future Agents**: This document is the single authoritative product and architecture specification for `BriefReady`. Do not duplicate or contradict it in other files. Where specific details from Prompt 0 were not present in the Phase 1 initialization prompt, placeholders are marked `[PENDING_PROMPT_0_IMPORT]` so they can be populated without guessing.

## 1. Hackathon Information

- **Project Name**: BriefReady
- **Team Name**: BELIEVERS
- **Repository**: `https://github.com/AkshayaReddyCh/BriefReady.git`
- **Event / Track**: `[PENDING_PROMPT_0_IMPORT]`

## 2. Team Responsibilities

- **Akshaya Reddy Cheguri (`AkshayaReddyCh`)**: Repository owner, backend & AI intelligence workstream (`D:\MEETANDHACK\BriefReady-Akshaya`, `backend` branch).
- **Vaishnavi Pottabathula (`VaishnaviPottabathula`)**: Collaborator, frontend & UX workstream (`D:\MEETANDHACK\BriefReady-Vaishnavi`, `frontend` branch).

## 3. Problem Statement

Software agencies, freelancers, and product teams frequently receive incomplete, ambiguous, or contradictory client briefs. Manual discovery leads to missed requirements, unverified assumptions, scope creep, and misaligned expectations between clients and delivery teams.

## 4. Product Vision

`BriefReady` transforms raw client briefs, notes, and transcripts into structured, evidence-backed requirement specifications. It identifies gaps deterministically, enforces an assumption firewall, generates adaptive client questionnaires, collects responses via a secure client portal, automatically updates project specifications with version history, and visualizes workflows and expectation alignment.

## 5. User Roles

- **Agency / Analyst / Developer User**: Authenticated user (or time-limited guest via `GUEST_TTL_HOURS`) who creates projects, uploads/pastes briefs, reviews AI analysis & evidence, manages questionnaires, reviews client responses, and tracks metrics/versions.
- **Client Stakeholder**: External participant accessing a specific questionnaire/review via a secure, link-based client portal without requiring full account creation.

## 6. Complete Application Workflow

1. **Project & Client Setup**: Create client and project workspace.
2. **Brief Ingestion & Analysis**: Submit raw brief text/documents; run AI extraction, classification, verification, and normalisation.
3. **Evidence & Gap Review**: Inspect highlighted source evidence, deterministic requirement coverage, and flagged assumptions.
4. **Adaptive Questionnaire Generation**: Generate targeted, branching questions to resolve ambiguities and missing requirements.
5. **Sharing & Client Portal**: Share secure portal link via WhatsApp or Gmail; client submits structured responses.
6. **Response Processing & Auto-Update**: Process client responses, update project requirements automatically, and record a new version snapshot.
7. **Visualisation & Alignment**: Generate "Play My Project" interactive diagrams (activity & use-case), dependency/change intelligence, and two-sided expectation alignment views.
8. **Metrics & Export**: Track requirement readiness metrics and version diffs.

## 7. Frontend Design Preferences

- React + TypeScript + Vite + Tailwind CSS + shadcn/ui + Radix UI + Lucide React + Motion for React.
- Interactive graph/diagramming via React Flow (`@xyflow/react`) and Dagre (`@dagrejs/dagre`).
- Clean, modular feature-based folder structure under `frontend/src/features/`.
- `[PENDING_PROMPT_0_IMPORT — specific visual theme, typography, or color palette tokens from Prompt 0]`

## 8. AI Intelligence Architecture

- Powered by Google Gen AI SDK (`google-genai`) with configurable `GEMINI_MODEL`.
- Modular pipeline under `backend/app/intelligence/`:
  - `extraction/`: Extract candidate requirements, actors, constraints, and goals from raw briefs.
  - `classification/`: Categorize requirements (functional, non-functional, business rule, constraint, etc.).
  - `verification/`: Cross-check extracted items against source text and rules.
  - `normalisation/`: Standardize requirement statements into testable, unambiguous specs.
  - `questionnaire/`: Generate adaptive, plain-language client questions for gaps/ambiguities.
  - `alignment/`: Compare agency interpretation vs. client expectations.

## 9. Evidence Analysis and Highlighting

- Every extracted requirement or flagged ambiguity links back to exact source spans/quotes in the original brief for transparent highlighting in the UI.

## 10. Deterministic Requirement Coverage

- Rule-based coverage checks (`backend/app/knowledge_base/`) evaluate completeness across required domain dimensions independently of LLM phrasing.

## 11. Assumption Firewall

- Implicit guesses or unstated details are explicitly quarantined as **Assumptions** rather than silently promoted to confirmed requirements until verified by the user or client.

## 12. Requirement Knowledge Base

- Structured domain templates and validation rules stored in `backend/app/knowledge_base/domains/` and `backend/app/knowledge_base/rules/`.

## 13. Questionnaire Generation & 14. Adaptive Branching

- Generates prioritized, client-friendly questions targeting unresolved gaps and quarantined assumptions.
- Supports adaptive branching where follow-up questions depend on prior client answers.

## 15. WhatsApp and Gmail Sharing

- One-click share workflows to send the secure client portal link via WhatsApp or Gmail with pre-filled context.

## 16. Secure Link-Based Client Portal

- Scoped, token-protected portal URLs allowing clients to answer questionnaires and review alignment without full platform onboarding.

## 17. Client Response Processing & 18. Automatic Project Updates

- Maps client answers back to open requirements/assumptions, resolves ambiguities, and automatically updates project state.

## 19. Version Management

- Immutable project specification snapshots and version diffs (`frontend/src/features/versions/`) whenever briefs are re-analyzed or client responses are applied.

## 20. Requirement Metrics

- Quantitative readiness scores: coverage percentage, ambiguity count, assumption count, client response completion, and readiness index.

## 21. Play My Project & 22. Activity and Use-Case Diagrams

- Interactive step-through ("Play My Project") and auto-laid-out Activity / Use-Case diagrams rendered using React Flow + Dagre and NetworkX graph structures.

## 23. Two-Sided Expectation Alignment

- Side-by-side comparison of Agency/Team understanding vs. Client expectations to surface scope mismatches early.

## 24. Dependency and Change Intelligence

- Graph-based dependency analysis (`NetworkX` on backend) to predict downstream impact when a requirement changes.

## 25. Security and Privacy

- Strict separation of public (`VITE_*`) and secret (`SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`) credentials.
- Explicit CORS origin allowlist (`ALLOWED_ORIGINS`).
- JWT verification (`PyJWT` with cryptography) and scoped client portal tokens.
- Guest session expiration controlled by `GUEST_TTL_HOURS`.
- No secrets committed to Git.

## 26. Future Scope

- `[PENDING_PROMPT_0_IMPORT — deferred/post-hackathon items from Prompt 0]`

## 27. Technical Stack

- **Frontend**: React, TypeScript (strict), Vite, npm, Tailwind CSS, shadcn/ui, Radix UI, Lucide React, Motion for React, React Router, TanStack Query, React Hook Form, Zod, React Flow (`@xyflow/react`), Dagre (`@dagrejs/dagre`), `@supabase/supabase-js`, Vitest, React Testing Library, Playwright.
- **Backend**: Python 3.12, `uv`, FastAPI, Uvicorn, Pydantic v2, Pydantic Settings, HTTPX, NetworkX, `google-genai`, `supabase`, `PyJWT[crypto]`, pytest.
- **Database & Auth**: Supabase (Postgres + Auth + Migrations in `supabase/`).

## 28. Judging Criteria

- `[PENDING_PROMPT_0_IMPORT — hackathon judging criteria from Prompt 0]`
