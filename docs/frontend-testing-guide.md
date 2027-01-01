# BriefReady frontend testing guide

## Start the local demo

From the frontend directory run npm run dev and open http://localhost:5173/preview. Use one browser profile and exactly the same hostname throughout. The demonstration stores fictional projects, client links and answers in localStorage under briefready.demo.2. The active page and identity use sessionStorage. This is shared, inspectable data on the local origin. Use invented names, addresses and requests only.

## Live guest verification

Start the configured Stage 3A API at http://127.0.0.1:8000 and open http://localhost:5173/. Use fictional input because Analyse sends the full message to Gemini through the API. The root always uses Gemini. Development demo routes are separate. Changing VITE_API_BASE_URL requires restarting Vite.

Run npm run typecheck, npm test, npm run build and npm run test:e2e from frontend with the Vite server running for Playwright. The live.spec.ts tests intercept requests and use the recorded first response from docs/stage3b/0.json. They do not require Gemini quota. Separate manual live results are in [the Stage 3B report](stage3b/README.md).

## Guest

1. Open /preview → Get Started. Try a scenario in the dropdown or Use sample request for Telugu and English. Try the exact request “No online orders. Include payment functionality.” Online orders stay excluded, payments remain requested and payment purpose is missing. The sentence rules are limited and require manual review.
2. Try fictional contact data and Preview email & phone masking → Apply masking. Only applied text is analysed. Patterns can miss data.
3. Analyse. Choose a classification, then a finding or highlighted source. The mixed booking example highlights both launch statements. Use Correct requirement for manual review. Edit the brief and deliverables. Return via Guest workspace for prior analyses.
4. Open Local demo · Explore → Clear guest session to remove all local guest projects and invalidate their links.

## Freelancer and client

1. Local demo · Explore → Explore as Freelancer opens the sample studio. Alternatively, Get Started → Sign In → Demo freelancer login. Sign up creates an empty local workspace with a fictional email and read-only demonstration password. Use the profile menu for settings and sign-out.
2. Search for Saffron Bakery. Open Bakery website, or use + New client → Save client → + Project, enter a project name and load the bakery scenario. The completed Menu redesign and incomplete Fitness application provide other starting points.
3. Select Questionnaire & playback → Generate Questionnaire for Client. Edit questions or preview English and Telugu. Draft edits save locally. Add and reorder choices, set priorities and required flags, and choose an earlier option under Show when. A parent must precede its dependents. Choose Preview → Share Link → Open client preview. This opens tab B. Leave the original tab A open. Close the modal in A. You may return to All projects.
4. In B choose Yes for cake requests and a contact channel. Switching to No removes the follow-up and its answer. For the six-answer journey choose Yes, Phone, WordPress, two dates and a budget. Choose Review answers → Submit responses. Refresh to verify the duplicate state.
5. In A find the bakery Client Updated notification and choose Review Updated Details. The analytics project has a separate seeded notification. Inspect the response changes, revised brief, new deliverables, metrics and V2. Reload and verify V2 persists. Unsure and conflicting statements need manual review. New submissions are staged for review before scope changes.
6. Each Share Link creates a separate snapshot. Under Responses try Expire or Revoke on a pending link. The other tab updates. /respond/invalid shows the invalid state. Sending or opening a localhost URL on another device cannot transfer this data. External compose actions require a manual send.

## Playback, approvals and export

- Open an unresolved Bakery website. Select Play My Project. Switch between Use cases, Activity and Playback. Use Next or Play to reach the cake question. Inspect the highlighted quote and choose Clarify with client or Preview hypothetical approval. Use zoom, fit, speed, restart and the text walkthrough. Arrow keys work with focus on a playback button. The diagram follows requirement review order, not inferred business logic.
- In Agreement, the seeded bakery mismatch compares custom administration with WordPress. Propose an approach. Accept as freelancer only and verify reapproval stays pending. Then accept as client. Collect new interpretations to repeat both roles locally.
- Open Fitness application → Versions. Compare V1 through V4. Add scope, inspect changed items and request selective reapproval. Save revision captures a new snapshot of edits. History is separate from current editable data.
- Under Resources, mark Logo received. Complete deliverables. Compare the resulting progress with clarity and readiness. Under Export, copy selected requirements, deliverables or the full brief. Print / Save PDF and questionnaire Export PDF open browser printing. Select Save as PDF in your browser.
- Local demo · Explore includes simulation shortcuts, project selection, history deletion and reset. Reset replaces all local demo data with fresh samples and invalidates previously shared links.

## Repeat verification

Run npm run typecheck, npm run build and npm test from frontend. With Vite running in default development mode run npm run test:e2e -- --workers=2. Set BR_CHROMIUM to a compatible installed Chromium executable if Playwright's bundled binary is absent. The tests use isolated browser contexts. Print tests inspect the document passed to print without saving a physical PDF.
