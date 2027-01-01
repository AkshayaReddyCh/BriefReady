# BriefReady — Supabase Setup Guide

## Required Environment Variables (`backend/.env`)

```env
APP_ENV=development
APP_ORIGIN=http://localhost:5173
ALLOWED_ORIGINS=http://localhost:5173

SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
SUPABASE_SECRET_KEY=your-supabase-secret-key
SUPABASE_JWT_SECRET=your-supabase-jwt-secret

GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-3.5-flash-lite
GUEST_TTL_HOURS=72
```

- `/health` and `POST /api/v1/analysis` continue to work even when `SUPABASE_*` variables are unset.
- Use `GET /api/v1/db/ready` to verify live Supabase PostgreSQL connectivity (`200 OK` when ready, `503` when unconfigured or unreachable).

## Applying Migrations in Order

Apply the SQL files in `supabase/migrations/` sequentially via Supabase CLI (`supabase db push` after linking) or the Supabase SQL Editor:

1. `supabase/migrations/0001_core_ownership_and_guests.sql`
2. `supabase/migrations/0002_analysis_and_requirements.sql`
3. `supabase/migrations/0003_questionnaires_sharing_and_responses.sql`
4. `supabase/migrations/0004_versions_alignment_resources_and_audit.sql`
5. `supabase/migrations/0005_rls_policies.sql`

> **Important**: Never apply migrations to an unverified remote project, and never commit `backend/.env`.
