# BriefReady — Database Schema Architecture

> **Status**: Versioned SQL migrations created in `supabase/migrations/0001..0005`. Not yet applied to a live Supabase instance.

## Entity Relationship Diagram

```mermaid
erDiagram
    freelancer_profiles ||--o{ clients : owns
    freelancer_profiles ||--o{ projects : owns
    freelancer_profiles ||--o{ notifications : receives
    guest_sessions ||--o{ projects : "owns (ephemeral)"
    guest_sessions ||--o{ questionnaire_share_links : bounds
    clients ||--o{ projects : has
    projects ||--o{ client_requests : receives
    projects ||--o{ ai_analyses : snapshots
    projects ||--o{ deliverables : tracks
    projects ||--o{ questionnaires : contains
    projects ||--o{ project_versions : versions
    projects ||--o{ expectation_interpretations : aligns
    projects ||--o{ activity_history : logs
    projects ||--o{ project_resources : tracks
    ai_analyses ||--o{ requirements : produces
    requirements ||--o{ requirement_evidence : grounded_by
    questionnaires ||--o{ questionnaire_questions : defines
    questionnaires ||--o{ questionnaire_revisions : publishes
    questionnaire_questions ||--o{ question_options : offers
    questionnaire_questions ||--o{ questionnaire_translations : translates
    questionnaire_revisions ||--o{ questionnaire_share_links : binds
    questionnaire_share_links ||--o| client_submissions : accepts
    client_submissions ||--o{ client_answers : records
    project_versions ||--o{ version_changes : diffs
    expectation_interpretations ||--o{ alignment_conflicts : surfaces
    alignment_conflicts ||--o{ proposed_resolutions : proposes
    proposed_resolutions ||--o{ approval_records : logs
```

## Migration Order & Table Summary

| Migration | Tables / Functions | Purpose |
|---|---|---|
| `0001_core_ownership_and_guests.sql` | `freelancer_profiles`, `guest_sessions`, `clients`, `projects`, `client_requests` | Auth-linked freelancer ownership, 72h guest sessions (XOR owner constraint), project lifecycle (`Active`/`Completed`/`Archived`) |
| `0002_analysis_and_requirements.sql` | `ai_analyses`, `requirements`, `requirement_evidence`, `deliverables` | Immutable historical AI snapshots, structured findings, Unicode code-point evidence spans, deliverables checklist |
| `0003_questionnaires_sharing_and_responses.sql` | `questionnaires`, `questionnaire_questions`, `question_options`, `questionnaire_translations`, `questionnaire_revisions`, `questionnaire_share_links`, `client_submissions`, `client_answers` | Draft editing, 5-language translations (`en`, `te`, `hi`, `mr`, `kn`), immutable published revisions, digest-only share links, duplicate-safe submissions |
| `0004_versions_alignment_resources_and_audit.sql` | `project_versions`, `version_changes`, `expectation_interpretations`, `alignment_conflicts`, `proposed_resolutions`, `approval_records`, `notifications`, `activity_history`, `project_resources`, `submit_client_questionnaire()`, `cleanup_expired_guest_sessions()` | Immutable approved versions, selective reapproval diffs, two-sided expectation alignment with mutual approval invalidation, atomic submission RPC |
| `0005_rls_policies.sql` | RLS policies on all 26 tables | Strict `auth.uid()` freelancer isolation and denial of direct anonymous enumeration |

## Design Principles

- **Selective JSONB**: Relational columns are preserved for all queryable fields (`status`, `canonical_id`, `priority`, `blocking`, `expires_at`, `revision_number`), while `JSONB` stores immutable AI snapshots (`raw_snapshot`), metric explanations, translated options, and version diffs.
- **Immutable Revisions & Versions**: `questionnaire_revisions` blocks `UPDATE`/`DELETE` via trigger; `project_versions` blocks mutation once `approval_status = 'Approved'`.
- **No Auto-Overwrite of Brief**: `submit_client_questionnaire()` records `client_submissions` + `client_answers`, sets `questionnaire_status = 'Client Updated'`, and notifies the freelancer without overwriting the approved brief.

## Project workflow migration 8

[20270101083116_project_workflows.sql](../supabase/migrations/20270101083116_project_workflows.sql) follows the seven deployed migrations. All seven matched the connected project statement history after newline normalization. No deployed file was changed.

- project_write rechecks owner identity and locks the active project. Reviews store server-generated previews with a base analysis and optional submission. Application inserts request, analysis, requirements, evidence, deliverables, changes and version in one transaction. A unique operation UUID returns the same version on retry. A stale preview cannot replace a newer analysis.
- questionnaires.draft stores one ordered canonical question array with options and conditions. This avoids partial array replacements during editing. Existing normalized draft tables are preserved. Published revisions remain immutable. The existing submit_client_questionnaire function owns receipt, answers, notification and status transitions.
- project_versions.context preserves source ranges, edits, resources, approval references and a workflow projection. Participating decisions carry forward only when their requirements and dependencies remain unchanged. Approval history stays on the originating version. Revisions create separate proposal rows.
- analysis_reviews and alignment_access use RLS and service-only grants. The latter stores expiring digests and an intended recipient. project_alignment serializes decisions. freelancer_dashboard aggregates the signed-in owner's data. Project lifecycle activity is recorded on backend writes.
- Hourly cleanup purges expired or revoked guest trees, expired alignment invitations and previews older than 24 hours. A transferred project has no guest FK. The new insert guard enforces one temporary project per guest. Before deployment check existing sessions for multiple projects. Do not delete unrelated projects to address that condition.


## Stage 7A · Design Alignment Studio · 2027-01-01

Pending local migration 20270101150000_design_alignment.sql adds design_rounds keyed by (project_id,version), linked to the project version and exact questionnaire link tuple. Current preferences and frozen metadata survive catalogue edits. Proposal history stores previous revisions and side-specific votes. Explicit reuse on a later project version never copies consent. Default guest cleanup cascades. The eight deployed migrations are unchanged.
