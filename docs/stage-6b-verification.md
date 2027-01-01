# Stage 6B consolidated frontend integration verification

Work completed in the Vaishnavi frontend workspace before Stage 7A. This report is in the backend documentation workspace for handoff. A separate Stage 6B master prompt was unavailable in this session. Scope follows the explicit integration request and Stage 6A report. The subsequent redesign is outside this verification.

## Integrated behavior

- LiveProject and ProjectWorkspace share features/projects/Walkthrough.tsx. Playback loads the saved analysis and /play for one project version, follows entry and outgoing edges, checks exact Unicode evidence slices, shows suggested actors, dependencies, blocked_by, impact and exclusions, and keeps local path history. It disables automatic advance at decisions. Exploration never submits a vote or an answer.
- Clarify opens question_id on the selected version. Guest navigation focuses the editable questionnaire field where available. Registered navigation selects the corresponding current-version question. Missing or conditional guest fields produce an explicit notice.
- Guest first save defaults to backend rules with optional fresh Gemini review. Transient Gemini analysis and the saved projection can differ. No demo playback is substituted on live routes.
- DecisionReview.tsx handles both participants. No hidden side is shown while waiting. Refresh, explain, draft proposal, accept, reject and revision checks use API responses. TraceRows presents answer IDs, requirements, evidence, dependencies, matching deliverables, suggestions and approved scope separately.
- PublicPortal, Questionnaire, Answers, services/analysis and services/workflow preserve canonical option values, language-independent branching and existing selections. Machine output is labeled. Failure retains the previous display and answers. The public approval fragment is cleared on mount.

## Results

| Check | Result |
|---|---|
| TypeScript, Vite production build, Vitest | PASS, 16 tests. Vite warned about the main bundle above 500 kB. |
| Existing Chromium suite | 26/27 on final combined run. Keyboard entry timed out, then passed alone in 5 seconds. All 27 scenarios passed across runs. These include demo and intercepted error tests. |
| Live Chrome guest, updated FastAPI, Supabase and Gemini | PASS. Mixed Telugu and English bakery request, guest save, 16 nodes, 22 edges, 20 exported trace rows. Two distinct alternatives, their outgoing transitions, back, restart, play/pause, exact evidence, linked question focus, 390px width and unchanged V1 were checked. |
| Live multilingual preview | PASS for Telugu, Hindi, Marathi and Kannada against English with a choice preserved. Earlier runs had HTTP 502 failures from AI review and translation. No native-speaker certification. |
| Registered owner and separate client | PASS. Real temporary Supabase test account, local FastAPI, loopback TLS mail capture and separate Chrome contexts. Blind submission, reveal, real Gemini mismatch, two independent V1 proposal votes, V2 reset of both votes, blocked payment and excluded ordering were observed. Temporary profiles were removed. No external inbox tested. |

Reproduce guest checks with BR_LIVE_STAGE6B set to the frontend origin pointing at the updated API, BR_CHROMIUM set to Chrome and npm run test:e2e -- stage6b.spec.ts --workers=1. The test uses live AI and a temporary guest workspace. Local QA used 5174/8001 and a separate 5175/8002 pair for the temporary mail harness. Existing services on 5173/8000 were not replaced. Guest fixtures follow the standard expiry policy.

## Outstanding

Visual redesign, actual external inbox delivery, arbitrary translation quality, exhaustive graph paths and browser-based cross-version consent carry were not certified. The signed-in quick analysis path still needs the account routing correction described in the Stage 7A handoff. No Stage 6B changes to backend source, deployed SQL or credentials.
