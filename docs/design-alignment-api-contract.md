# Design Alignment Studio · API v1 · 2027-01-01

First handoff for AntiGravity. Base /api/v1. JSON responses use HTTP 200 unless indicated. Migration 20270101150000_design_alignment.sql is local and pending approval. Catalogue and recommendations work independently. No changes to existing publish, submit, analysis or functional alignment bodies.

## Identity and integration

Account owners send Authorization Bearer with their Supabase access token. Guests use the existing 72h HttpOnly session and X-CSRF-Token on writes. Never retry a rejected bearer as guest. POST /projects (account only, 201) takes the same {name, original_request, description?} as POST /clients/{cid}/projects and returns an unassigned project. PATCH /projects/{pid} with client_id before inviting a registered project's client. Use POST /questionnaires/translate?language=te with an authenticated draft {title,questions} for stateless account preview. Guest preview remains /guest/questionnaires/translate. Saved drafts use the existing project routes.

Public clients never need login. Send the fragment token in a POST body with credentials omitted. Clear the fragment immediately. Never put tokens in logs, query strings or storage. A questionnaire link can collect preferences only. A separate client-only approval link goes to the current assigned email or, for a guest, the recipient specified on invite. Possession proves mailbox link access only. Do not expose owner notes or imply verified legal identity.

## Catalogue

GET /design/references returns {references:Reference[]}. GET /projects/{pid}/design/recommendations returns {category:string, fallback:boolean, references:Reference[]}. Use the complete catalogue to override ranking. Show only available previews. An empty recommendation list means no verified assets. Never preselect recommendations as client choices.

Reference schema example (metadata pending delivery)

~~~json
{"id":"quiet-form","version":1,"name":"Quiet Form","categories":["business","portfolio"],"tags":["Minimal and Elegant"],"description":"Editorial showcase with a restrained product gallery.","asset_id":"quiet-form-v1","desktop":null,"mobile":null,"source":null,"license":null,"characteristics":["Whitespace","Editorial gallery"],"available":false}
~~~

AntiGravity maps asset_id to a complete website preview. Supply reviewed desktop and optional mobile asset identifiers, source and license for activation. No placeholder URL is usable. Increment version for changed content. Published snapshots retain old metadata. Keep historical assets addressable. Supported category keys are business, ecommerce, healthcare, portfolio and application. IDs are opaque strings.

## Owner workflow

GET /projects/{pid}/design returns State. POST /projects/{pid}/design takes one of the following JSON actions. version is the current integer project version. revision is the current visual proposal number starting at zero. All writes return State. Use the latest response for subsequent writes.

~~~json
{"action":"offer","version":1,"link_id":"00000000-0000-4000-8000-000000000001","references":[{"id":"quiet-form","version":1}]}
{"action":"skip","version":1}
{"action":"propose","version":1,"revision":0,"direction":"Use the selected gallery with larger captions.","references":[],"feasibility":"Use existing photography."}
{"action":"approve","version":1,"revision":1}
{"action":"reject","version":1,"revision":1,"reason":"Revise the navigation."}
~~~

Publish an ordinary questionnaire, then offer once using publish.link.id before sending the URL. Offer takes 0–12 unique available references. Empty permits external URLs, comments and undecided responses when assets are pending. Skip is for a nonvisual project before offering. Propose only after preferences. References must be in the frozen offer. Feasibility is private. No additional blind interpretation is collected. Compare immutable client preferences and the proposed direction side by side. Creation never votes. Proposing again requires the last revision, appends a revision and starts with no votes.

POST /projects/{pid}/design/invite with {version,revision} and guest-only recipient email sends /design#token=… via backend SMTP. Returns {expires_at} only. Invite expires within 48h and cannot outlive guest access. Reinviting replaces the previous capability. POST /projects/{pid}/design with {action:"revoke",version,revision} disables the current approval link. A functional approval token is never a visual vote.

## Client workflow

POST /portal/design/open with {token} from the ordinary questionnaire URL returns {offered,revision_id,preferences} or 404 if no offer. POST /portal/design/preferences submits once before the normal questionnaire submission, returning the same shape. On retry, read the saved selection first. Unsaved edits are local. Language switching must preserve IDs, reference versions and original free text. No server URL retrieval.

~~~json
{"token":"<questionnaire capability>","revision_id":"00000000-0000-4000-8000-000000000002","choice":"selected","references":[{"id":"quiet-form","version":1}],"overall":"Welcoming","liked":["Large photos"],"disliked":["Small text"],"changes":"Increase caption size","comments":"","urls":["https://example.org/"]}
~~~

choice is selected (one or more references), none, undecided or recommend (no references). All other preference fields optional. Text max 2000 characters, liked/disliked up to 12 strings of 1–200 characters each, up to five HTTP(S) URLs without credentials. Render as untrusted text. No color, font or layout requirements.

POST /portal/design/approval with {token,action:"read"|"approve"|"reject",revision?,reason?} uses the separate email token. Pass the exact positive revision for votes. Returns public State without private notes, invitation details or prior history. No client can supply an actor or project ID.

## State and history

~~~json
{"version":1,"status":"awaiting_approval","revision":1,"revision_id":"00000000-0000-4000-8000-000000000002","offered":[],"preferences":{"choice":"recommend","references":[],"urls":[],"liked":[],"disliked":[],"overall":"","changes":"","comments":""},"proposal":{"revision":1,"direction":"Use a clean editorial layout.","references":[],"feasibility":"","votes":{"freelancer":"approve"},"reasons":{}},"history":[]}
~~~

status is not_started, not_applicable, awaiting_preferences, preferences_received, awaiting_approval, one_approved, rejected, agreed or review_required after project version change. Empty proposal, revision_id and preferences are null. Owner history contains prior proposals. GET /projects/{pid}/design?version=1 retrieves that version. Each side may vote once on the current open revision. Rejection closes it. Only two approvals of that revision produce agreed. New versions require review if previously applicable. Old votes stay in history.

GET /projects/{pid}/export adds design and approved_visual_direction (null unless agreed) when installed. Keep brief, freelancer_edits, suggested_acceptance and approved_scope intact. Unsettled required visual work gates readiness.ready. Use activity and notification polling. Each traceability row uses existing r_ IDs, q_ IDs, answer UUIDs, evidence offsets and functional agreement revisions. /play nodes use requirement and question_id. Do not create new functional decisions for the visual panel.

## Errors and compatibility

Standard error envelope error.message and error.code. 401 missing or invalid identity, 403 CSRF, 404 unavailable or unowned, 409 duplicate, stale version or invalid transition, 410 closed capability, 422 malformed fields or invalid references, 502 mail failure, 503 missing configuration or migration. On 409 refresh the current state. Never retry votes automatically. Hide unavailable Studio controls on older deployments. Existing clients may ignore additive fields.

Migration adds a private project/version design record and transactional RPC. It reuses existing ownership, immutable questionnaire revisions, share links, versions, activity and notifications. Functional interpretation tables require registered participants and canonical functional decisions, so they cannot safely hold guest visual consent. No deployed SQL is changed.

### Change log

v1.2 additive dashboard fields. GET /api/v1/dashboard returns visual_pending for active projects with unresolved Studio rounds and recent[].visual_status when the migration is installed. Existing scores remain functional metrics. Use export.readiness.ready for the combined gate. PUT /api/v1/projects/{pid}/brief preserves omitted edit fields. Submit an explicit empty list or empty summary to clear it.

Initial v1 contract. Record any further contract changes here before integration.

v1.1 additive recovery actions. On review_required the owner may POST {"action":"reuse","version":2} to /projects/{pid}/design. This retains the last round's submitted preferences, frozen references and original revision_id, with zero proposal revisions and no votes. Returns 409 if the last round has no preferences. Alternatively offer a fresh selection. If an unanswered offer's link closes, offer again on a new pending link for the same version. Only unanswered, closed offers can be replaced.
