# Frontend feature audit

This audit covers the frontend-first local demo on branch frontend, based on 23cc407. All paths start at /preview unless otherwise indicated. TESTED means the stated scenarios ran, not that every variation was exercised.

| Feature | Implementation | Verification | Data mode | Navigation | Remaining integration |
|---|---|---|---|---|---|
| Entry, artwork, guest input | IMPLEMENTED | Playwright, 7 widths | Browser | Get Started | Live guest identity and TTL |
| Accounts and settings | IMPLEMENTED | Demo login, registration, rename and sign-out in Playwright | Simulated | Get Started → Sign In | Supabase Auth, recovery emails, enforcement |
| Dashboard and clients | IMPLEMENTED | Playwright create, rename, search, delete, switch | Browser storage | Local demo · Explore → Explore as Freelancer | Account-scoped CRUD and access policies |
| Project lifecycle | IMPLEMENTED | Playwright create, complete, reopen and reload | Browser storage | Dashboard → + Project or a project row | Durable project API |
| Scenarios and custom requests | IN_PROGRESS | Vitest anchors for 10 samples, firewall and guest browser flows | Local rules | Get Started → Choose a sample scenario | Gemini, semantic verification, multilingual normalization |
| Findings, corrections and evidence | IMPLEMENTED | Vitest offsets and Playwright filters, corrections, source links | Browser | Project → Requirements | Verified source offsets, historical evidence |
| Questionnaire and draft editing | IMPLEMENTED | Playwright conditional fields, authoring, copy, export | Browser | Clarify → Generate Questionnaire for Client | Adaptive generation, prioritization, translation and draft API |
| Sharing and link lifecycle | IMPLEMENTED | Playwright publication, invalid, expired and revoked links | Local simulation | Modal → Share Link or project → Responses | Secure tokens, real expiry, external delivery |
| Client portal | IMPLEMENTED | Two-tab browser tests, validation, inactive answers, duplicate and receipt | Local simulation | Open client preview → /respond/:token | Server validation and atomic submissions |
| Notifications and review | IMPLEMENTED | Browser storage events, Vitest duplicate review and conflict guards | Local simulation | Client Updated → Review Updated Details | Realtime, recovery polling, concurrency and reanalysis |
| Requirement metrics | IMPLEMENTED | Unit tests and browser review | Computed locally | Project → readiness or category buttons | Agreed backend formulas and domain applicability |
| Playback | IN_PROGRESS | Playwright mode switching, steps, pause at open question, restart | Derived review graph | Play My Project | Semantic workflows, actor extraction, full dependency graph |
| Alignment | IMPLEMENTED | Playwright mismatch, unilateral and mutual acceptance | Role simulation | Activity → Expectation alignment | Private submissions and signed approvals |
| Versions and scope | IMPLEMENTED | Browser revision creation and comparison, selective approval | Local snapshots | Activity → Versions | Server history, transitive impact and approval policies |
| Resources and deliverables | IMPLEMENTED | Browser receipt, completion and copy | Browser | Brief → Resources or Deliverables | Durable ownership and receipt records |
| Privacy and export | IMPLEMENTED | Browser masking, reset, copy, text download and intercepted print documents | Browser | Request masking, Export, Local demo · Explore | Sensitive-data detection, audited exports, secure deletion |
| Demonstration centre | IMPLEMENTED | Browser role selection and reset | Development only | Local demo · Explore | Exclude from deployed live client |

## Boundaries

A browser origin is the trust boundary of this exercise. Links can be inspected, copied or modified by anyone with local profile access. This is unsuitable for real client data. Account sign-in uses an email match and read-only dummy password. The separate client role on alignment is simulated in the project workspace. Link delivery, email sending, real identity checks, server privacy and recovery are absent. The app offers manual browser print-to-PDF. Physical printing and external compose services have not been tested.

The walkthrough uses topic rules and labels possible outcomes. The optional diagram models requirement review, not a generated implementation plan. Eligibility and conflicts are rule-based. Selective reapproval tracks explicitly selected changes. Scope change impact uses linked items and direct dependencies. Optional items still need a decision. A response alone does not guarantee a ready project. The percentages are demo formulas, not official backend metrics. The aggregate averages clarity, mutual alignment, required resource receipt when applicable and delivery completion, with a cap for unresolved dependencies. Coverage counts open decisions mapped to draft questions.
