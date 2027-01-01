# Frontend-first demonstration handoff

## Stage 3B · 2027-01-01

The frontend branch now uses the Stage 3A stateless Gemini endpoint at the root route. The guest session keeps edits in memory. The development demo remains at /preview. VITE_API_BASE_URL defaults to http://127.0.0.1:8000. Credentials belong only on the backend.

TypeScript and production build passed. Vitest passed 11 tests and Chromium passed 27. Five live submissions returned HTTP 200. See docs/stage3b/README.md for actual responses, metrics and screenshots.

Next investigate the ordering contradiction in the backend. The summary recognized the conflict but the findings confirmed ordering with only one quote. The frontend preserves the response. Secure links, approvals and persistent history still need APIs. Playback illustrates requirements only.


The frontend branch in BriefReady-Vaishnavi remains on local baseline 23cc407. New edits are intentionally uncommitted. GitHub work and backend development are postponed. The project-specific testing instructions and audit are in [frontend-testing-guide.md](frontend-testing-guide.md) and [frontend-feature-audit.md](frontend-feature-audit.md).

## Stages 2–18

- Preserved the Phase 2A landing, editor, evidence, modal and export features. The development entry at /preview now loads the interactive local workspace. /respond/:token opens the role-specific portal. Production keeps the live route with the existing health check.
- The typed local repository in frontend/src/demo/repository.ts and the model in model.ts manage browser-only state. Session storage holds navigation and the account ID. The storage event refreshes other tabs. A per-token browser lock guards client submissions when supported. This is not a multi-user database or a secure authorization mechanism.
- scenarios.ts holds ten source scenarios and seven independent projects for three clients. New custom requests use limited local sentence rules. Original Unicode offsets are validated before rendering. Manual changes, response review, scope updates and explicit revisions snapshot the project.
- The freelancer dashboard, guest entry, profile flows, project CRUD, readiness metrics, publication and response history are connected to the same project state. The two roles use a shared conditional field renderer. Portal responses wait for review before affecting scope. Active links are snapshots. The demo supports manual expiry and revocation.
- React Flow, Dagre and Motion render a lazy-loaded review graph. Two-role agreement and revision comparison are available inside the project. Resources, editable deliverables, clipboard output, isolated print documents, text downloads and privacy controls are functional locally.

## Stages 19–21

- npm run typecheck and npm run build passed. A production asset scan found no sample request, seeded client name or demonstration store marker.
- Vitest passed 10 tests. Chromium Playwright passed 18 tests in the final run, including all eight original journeys. Coverage includes 1920, 1440, 1366, 1024, 768, 390 and 360 px entry layouts and 1440, 768 and 360 px two-tab reviews. A separate six-answer dashboard review verified V2 and linked evidence after refresh. Inspected screenshots of desktop, tablet and mobile layouts. Print verification intercepted print documents, with no physical PDF saved.
- Next integration work includes production guest and owner identity, isolation and access control, storage, semantic AI analysis, adaptive questions, signed sharing links, event reconciliation, workflow semantics and authoritative version history. See the audit for per-feature limitations.

---

## Historical Phase 2A notes (superseded by the demo above)



Vaishnavi clone, frontend branch. Backend work remains separate on backend. Shared progress documents left untouched per Phase 2A instructions.

## Working locally

Run npm run dev from frontend. Open http://localhost:5173/ for guest entry. At http://localhost:5173/preview choose Get Started → Use sample request → Analyse. This development route loads one labelled fixture. Editing the sample invalidates the preview. Production has no fixture chunk.

- FR-002 TESTED. Responsive landing, animated illustrations, reduced motion, About, interactive example, same-page guest editor with paste, clear, sample, character count and focus. Drafts live in memory. Sign In is disabled.
- FR-009 IN_PROGRESS. Frontend tested against fixture spans including conflicts, overlap, repeated text and Unicode. Offsets assume Unicode code points with exclusive end. Invalid quotes and missing evidence are ignored.
- FR-012 and FR-013 IMPLEMENTED in preview. Native dialog, scrollable form, conditional fields, authoring and preview, mobile sheet, Escape and focus restoration. Answers are temporary preview state.
- FR-014 and FR-018 IN_PROGRESS. Clipboard and text downloads, editable brief and checklist. Share controls require a server callback returning an HTTPS portal URL. No PDF, persistence or client submission.
- FR-020 and FR-022 await backend metrics and diagrams. Preview shows supplied clarity and classification counts. Playback is disabled.

## Integration

Only GET /health is used on the normal analysis path. No draft is transmitted. Next agree on guest session and project creation, adapt analysis and evidence responses to the local Zod view model in src/services/analysis.ts, then connect questionnaire generation and secure sharing of edited questions. Confirm offset semantics before live use. Auth, masking, recovery and AI are pending.

## Verification

npm run typecheck and npm run build passed. Vitest passed 4 tests. Playwright passed 8 tests with the local Vite server and BR_CHROMIUM pointing to installed Chromium headless shell 1243. Default Playwright installation expected 1260. Tested 1920, 1440, 1366, 1024, 768, 390 and 360 px widths, plus offline error handling. Reviewed desktop and mobile screenshots including mobile results and questionnaire. Browser tests use reduced motion. No live AI or backend integration tests.

## Original artwork

The reference image was absent. Built-in imagegen prompts for frontend/src/assets/illustrations in file order follow.

### developer.png

A young female freelance software engineer messy bun wearing over-ear headphones in ergonomic wheeled chair, seen from behind three quarter facing LEFT, typing at complete desk with articulated lamp, two monitors displaying programming code and website wireframe, laptop, keyboard mouse coffee mug small potted plants. Full desk and feet. Use case illustration-story. Square isolated spot illustration on pure solid WHITE. Chic French editorial cartoon in delicate dark chocolate brown pen outlines, charming expressive confident fine linework, airy white interiors, very sparse hatching, dark ink hair, tiny flat light peach accents only. No background, no words or letters, no border, entire subject within frame fills canvas.

### client.png

A young curly dark haired male client in casual sweatshirt and socks lounging cross-legged in plush midcentury armchair looking down at smartphone, smiling, facing RIGHT, leafy potted plant beside chair. Above head a thought cloud with hand drawn calendar, website wireframe, lightbulb and question marks. Use case illustration-story. Square isolated spot illustration on pure solid WHITE. Chic French editorial cartoon in delicate dark chocolate brown pen outlines, charming expressive confident fine linework, airy white interiors, very sparse hatching, dark ink hair, tiny flat light peach accents only. No background, no words or letters, no border, entire subject within frame fills canvas.

## Frontend review · 2026-12-31

On frontend, open http://localhost:5173/preview for the local demo. Overview summarizes scope and decisions. Requirements links evidence, Clarify manages questionnaires, Play My Project walks through possibilities, Brief collects exports and resources, and Activity covers alignment, responses and revisions. Metrics omit resource credit when no resources are required.

Typecheck and production build passed. Vitest passed 11 tests and Playwright passed 19 Chromium tests. Desktop and mobile captures are in docs/review. The root route checks health only. Authentication and sharing are local simulations. Playback uses topic rules. Next review the screens with the owner and confirm the live request and response schemas with the backend team.
