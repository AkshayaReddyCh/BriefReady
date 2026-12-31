# BriefReady — Authoritative Project Context

> **Note for Future Agents**: This document is the single authoritative product and architecture specification for `BriefReady`. Do not duplicate or contradict it in other files.

## 1. Hackathon Information

- **Project Name**: BriefReady
- **Tagline**: *Make sure you both mean the same thing.*
- **Hackathon**: MEETANDHACK (Round 2 — Final Implementation Round)
- **Team Name**: BELIEVERS
- **Official Development Window**: 31 December 2026, 10:00 AM IST to 2 January 2027, 10:00 AM IST
- **Repository**: `https://github.com/AkshayaReddyCh/BriefReady.git`

## 2. Team Responsibilities

- **Akshaya Reddy Cheguri (`AkshayaReddyCh`)**: Repository owner; Backend, database, AI integration, requirement intelligence, evidence verification, authentication, security, and integration (`D:\MEETANDHACK\BriefReady-Akshaya`, `backend` branch).
- **Vaishnavi Pottabathula (`VaishnaviPottabathula`)**: Collaborator; Frontend, UI/UX, interactive visualisation, questionnaire interface, client portal, documentation, and testing (`D:\MEETANDHACK\BriefReady-Vaishnavi`, `frontend` branch).
- **Shared**: Both contribute to deployment and demonstration.

## 3. Problem Statement

Software agencies, freelancers, and product teams frequently receive incomplete, ambiguous, multilingual, or contradictory client briefs. Manual discovery leads to missed requirements, unverified assumptions, scope creep, and misaligned expectations between clients and delivery teams.

## 4. Product Vision

`BriefReady` transforms raw client briefs, notes, and messages (including Telugu, English, and Hinglish) into structured, evidence-backed requirement specifications. It identifies gaps deterministically, prevents semantic assumptions, generates adaptive client questionnaires, collects responses via a secure no-login client portal, automatically updates project specifications with version history, and visualizes workflows and two-sided expectation alignment.

## 5. User Roles & Authentication

- **Guest User (No Mandatory Registration)**:
  - Guest analysis without registration.
  - Guest questionnaire generation and sharing.
  - Temporary guest response retrieval via a secure separate guest recovery link.
  - Proposed 72-hour guest sharing expiry (`GUEST_TTL_HOURS=72` target in Phase 2+).
  - No permanent guest account history.
- **Authenticated Freelancer / Agency User**:
  - Freelancer authentication via Supabase Auth.
  - Persistent project history, multiple clients per freelancer, multiple projects per client.
  - Saved messages, analyses, and questionnaires; project completion tracking.
- **Client Stakeholder**:
  - Accesses secure, unique link-based client portal without registration or login.

## 6. Three Signature Innovations (Round 1 Commitments — Mandatory Priority)

1. **Multilingual Adaptive Clarification**:
   - Regional and mixed-language understanding (Telugu, English, Hinglish).
   - Original language preservation alongside translated interpretation and original language evidence.
   - AI-generated selectable questions with conditional branching and minimal client typing.
2. **Interactive Requirement Playback ("Play My Project")**:
   - Interactive use-case diagrams, activity diagrams, workflow visualisation, and dependency graphs.
   - Play, pause, resume, and restart step-by-step playback.
   - Pause at unresolved decisions and clarify directly from a blocked step.
   - Recalculate diagrams after client responses; distinguish assumptions from confirmed steps.
   - Placed alongside **Generate Questionnaire** after analysis.
3. **Two-Sided Expectation Alignment**:
   - Independent freelancer interpretation and independent client interpretation.
   - Hidden answers until independently submitted.
   - Requirement, responsibility, resource, and deadline comparison.
   - Mismatch detection, resolution proposals, explicit agreement, and selective reapproval.

## 7. Complete Application Workflow & Project Management

1. **Landing & Entry**: Animated BriefReady branding, Get Started reveals Sign In at the top and client request editor on the same page.
2. **Brief Ingestion & Analysis**: Analyse without mandatory registration; results appear below the original request (same-page interaction).
3. **Evidence & Gap Review**: Interactive source highlighting, contradiction highlighting, deterministic requirement coverage, and assumption firewall.
4. **Playback & Questionnaire**: Play My Project alongside Generate Questionnaire; complete scrollable questionnaire popup with dimmed background (no page-by-page wizard).
5. **Sharing & Client Portal**: WhatsApp/Gmail redirect with prefilled message, default email compose fallback, clipboard share link, copy questions, PDF export, secure unique links with expiry/revocation, or manual client response pasting.
6. **Client Updates & Auto-Reanalysis**: Status lifecycle (`Draft`, `Pending`, `Client Updated`, `Review Updated Details`, `Reviewed`, `Needs Clarification`), Supabase Realtime notifications with reconnection/polling fallback, duplicate submission prevention, stale response detection, incremental reanalysis, automatic deterministic metrics recalculation, evidence/deliverables/diagrams updates, and version creation.
7. **Project Management**: Editable project brief, editable deliverables checklist, copying and exporting, client/project management, project timeline, version history, scope change detection, dependency impact analysis, selective reapproval, and preservation of unaffected approvals.

## 8. Frontend Design Direction

- **Colour Palette**:
  - Deep chocolate: `#361D19`
  - Soft peach: `#FFD1B5`
  - Warm ivory: `#FFF8F1`
  - Terracotta accents and dark espresso text.
- **Design Principles**:
  - Elegant typography, fine chocolate line illustrations, responsive layouts, intentional spacing, subtle professional animations.
  - **Forbidden**: No permanent left sidebar, no generic dashboard layout, no PowerPoint-style presentation screens, no excessive rectangular cards.
- **Landing Page**:
  - Animated BriefReady branding.
  - Freelancer professional workstation on left (coding monitors and laptop).
  - Client with floating thought illustrations on right; subtle background artwork.
  - **Get Started** button; About section immediately below with natural scrolling.
- **Post-Get-Started Same-Page Flow**:
  - Reveal Sign In at top and client request editor; show results below original request; scrollable questionnaire overlay with dimmed background; contextual actions and panels.

## 9. AI Intelligence Architecture

- Powered by Google Gen AI SDK (`google-genai`) with configurable `GEMINI_MODEL`.
- Multilingual & mixed-language interpretation (Telugu, English, Hinglish) with original language preservation and translated interpretation.
- Structured requirement extraction: explicit deliverables and constraints, responsibility identification, deadline and budget identification.
- Requirement normalisation into: confirmed requirements, missing requirements, ambiguous requirements, contradiction detection, explicit exclusions, optional and proposed requirements.
- Context-aware interpretation, semantic assumption prevention, stable requirement IDs.
- Domain-specific JSON knowledge bases and deterministic applicability rules (`backend/app/knowledge_base/`).
- Consistency without depending on caching; evidence-based verification; repeated uncached consistency testing.

## 10. Evidence Analysis and Highlighting

- Exact original source quotations with character-position mapping.
- Interactive source highlighting: clicking a requirement highlights its evidence; highlights both conflicting statements.
- Semantic verification of source meaning, negation and exclusion detection.
- Highlight client clarification evidence; preserve historical source evidence; never manufacture evidence for missing items.

## 11. Questionnaire & Sharing Specifications

- AI-generated clarification questions with prioritisation of critical decisions, dependency-aware branching, and duplicate question elimination.
- Input types: selectable options, radio buttons, multiple-selection checkboxes, dropdowns, calendar selection, numeric answers, custom answers, `Other` option, `Unsure` option.
- Authoring: question editing, adding/removing questions, questionnaire preview, reordering.
- UI: complete scrollable questionnaire popup with dimmed background (no page-by-page wizard).
- Sharing: WhatsApp redirect (prefilled), Gmail redirect (prefilled), default email compose fallback, clipboard share link, copy questions, PDF export, secure unique links with expiry/revocation, client submission without login, manual client response pasting.

## 12. Deterministic Requirement Metrics

All metrics MUST be calculated deterministically:
- Confirmed requirements
- Ambiguous requirements
- Missing decisions
- Contradictions
- Requirement clarity
- Questionnaire coverage
- Expectation alignment
- Resource readiness
- Delivery progress
- Overall project readiness
- Critical blocking decisions

## 13. Security and Privacy

- Strict separation of public (`VITE_*`) and secret (`SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`) credentials.
- Explicit CORS origin allowlist (`ALLOWED_ORIGINS`).
- JWT verification (`PyJWT` with cryptography) and scoped, expirable/revocable client portal tokens.
- Guest session expiration (`GUEST_TTL_HOURS`, proposed 72h for guest sharing).
- No secrets committed to Git.

## 14. Future Scope (`FUTURE_SCOPE`)

Architecture must remain extensible for:
- OCR and screenshot analysis
- PDF and Word document import
- Voice transcription
- WhatsApp chat import and Gmail integration
- Browser extension
- Reusable domain templates
- Advanced technical diagrams
- Personalised insights and team collaboration
- Optional RAG and offline support

## 15. Technical Stack

- **Frontend**: React, TypeScript (strict), Vite, npm, Tailwind CSS, shadcn/ui, Radix UI, Lucide React, Motion for React, React Router, TanStack Query, React Hook Form, Zod, React Flow (`@xyflow/react`), Dagre (`@dagrejs/dagre`), `@supabase/supabase-js`, Vitest, React Testing Library, Playwright.
- **Backend**: Python 3.12, `uv`, FastAPI, Uvicorn, Pydantic v2, Pydantic Settings, HTTPX, NetworkX, `google-genai`, `supabase`, `PyJWT[crypto]`, pytest.
- **Database & Auth**: Supabase (Postgres + Auth + Realtime + Migrations in `supabase/`).

## 16. Official Judging Criteria (100 Marks Total)

- Core workflow runs end to end: **30 marks**
- Technical depth and reliability: **25 marks**
- Progress against Round 1 plan: **20 marks**
- Three named improvements (Signature Innovations): **15 marks**
- Usability: **10 marks**

**Submission Requirements**: Working application, judge-accessible repository, deployed link or functional demonstration, architecture documentation, technical decisions, AI/API/library disclosures, testing and feedback evidence, and genuine team contribution details.
