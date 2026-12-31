# Phase 2A frontend handoff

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
