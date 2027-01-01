# Backend testing and deployment

Run from BriefReady-Akshaya using PowerShell and Python 3.12. Keep credentials in backend/.env. Use a dedicated test project for future runs. Local SQL testing uses PGlite with stubbed Supabase Auth tables, roles and auth.uid. No remote DDL is involved.

## Regression and PostgreSQL tests

```powershell
Set-Location backend
uv sync --frozen
.venv/Scripts/python.exe -m pytest -q
$env:PGDIR = Join-Path $env:TEMP 'briefready-pg-tests'
npm.cmd install --prefix $env:PGDIR --ignore-scripts --no-audit --no-fund @electric-sql/pglite
.venv/Scripts/python.exe -c "import pathlib,os;from app.services.analysis import analyse;pathlib.Path(os.environ['PGDIR'],'analysis.json').write_text(analyse('We need a bakery website with a menu. Maybe online ordering.', None).model_dump_json(), encoding='utf8')"
node tests/postgres.cjs
.venv/Scripts/python.exe -m pytest -q tests/test_postgres_flow.py
```

The standalone SQL checks cover all eight migration files, role isolation, guest expiry cascades, replay, transfer, aligned scope, revision changes and selective carry-forward. The engine supplies gen_random_uuid natively. The harness removes the pgcrypto extension installation in memory. The FastAPI integration replaces only the database transport with a local SQL adapter. The alignment test also supplies an owner identity and captures SMTP mail in memory.

Set BR_LIVE_AI=1 and rerun the suite with PGDIR set to opt into real billable Gemini analysis and translation. Without that flag the Telugu round trip is skipped. Without PGDIR the three database integration tests are skipped. The live test runs an original Telugu analysis, four translation projections, an answer submission, reanalysis and application to version 2. Review translations with speakers before shipping.

## Explicit live Supabase tests

The following opt-in scripts create transient fixtures on the named project. They never apply migrations. They use admin-created confirmed test identities, real password sign-in and separate sessions. The portal test inserts a revision directly to exercise the deployed submission function without the pending publishing migration. Test scripts delete only their own fixtures in finally blocks. Avoid interrupting them.

```powershell
$env:BR_TEST_PROJECT = 'kwhpgwhcccxbzmmmwsyn'
.venv/Scripts/python.exe verify_live_projects.py
.venv/Scripts/python.exe verify_live_portal.py
```

After reviewed deployment test /dashboard, guest creation, /reviews, apply, draft, publish and portal from two browsers on an HTTPS staging domain. Race two submissions and applications. Only one row should result. Repeat after expiration and transfer. Verify an old link cannot read private content. Verify Google and recovery using actual provider accounts. Exercise SMTP with a separate controlled client mailbox. Check a revised proposal requires two new votes. Check Supabase security and performance advisors again.

## Deployment

1. Review [project_workflows SQL](../supabase/migrations/20270101083116_project_workflows.sql) for reference only. Migration 8 is already deployed. Do not reapply. Use the migration version actually recorded by Supabase when synchronizing. Keep private unexposed. Newly created tables require service_role grants only. The cleanup job will delete expired and revoked guests and dependent temporary data. Verify retention expectations before enabling.
2. Install locked backend dependencies with `uv sync --frozen --no-dev`. Set APP_ENV=production, APP_ORIGIN to the exact HTTPS frontend origin without a trailing slash and ALLOWED_ORIGINS to exact comma-separated HTTPS origins. Keep API and frontend same-site. Configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, server-only SUPABASE_SECRET_KEY, GEMINI_API_KEY and GEMINI_MODEL. Leave SUPABASE_JWT_SECRET empty for asymmetric signing. GUEST_TTL_HOURS defaults to 72. For alignment mail set SMTP_HOST, SMTP_PORT (implicit TLS, default 465), SMTP_SENDER, SMTP_USERNAME and SMTP_PASSWORD.
3. From backend run `uv run --frozen --no-dev uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1 --no-access-log` behind HTTPS ingress. Trust forwarding headers only from your ingress. Route /health to liveness and /api/v1/db/ready to database reachability. Readiness checks connectivity only. Confirm the new RPCs separately. Set ingress timeout above the AI retry window and enforce a 256 KiB request cap, shared IP quotas and a separate model spend budget. Do not log bodies, URLs with auth codes, tokens, cookie headers or model inputs.
4. Keep one always-running worker for hourly cleanup or schedule the same function server-side in a controlled job. Monitor cleanup failures and validate guest data removal. Configure public routes and provider redirects per [contract](api-contract.md) and [Google setup](google-oauth.md). A localhost link cannot be used on another device.
5. For rollback, stop workflow writes and run the preceding app version. Preserve database history, approvals and evidence. Review any corrective SQL as a forward migration.


## Stage 7A · Design Alignment Studio · 2027-01-01

Run pytest with PGDIR for isolated SQL and BR_LIVE_AI=1 for billable Gemini checks. tests/test_design.py covers Studio behavior. For the additional native race test on Windows install @embedded-postgres/windows-x64@17.12.0-beta.19 and pg with npm --ignore-scripts into a temporary prefix. Set BR_NATIVE to that prefix. Generate PGDIR/analysis.json as above. Run .venv/Scripts/python.exe -B tests/native_design.py from backend. It starts and stops an authenticated loopback-only disposable cluster, validates its data directory, and runs tests/design_concurrency.cjs using independent connections. The test bootstrap substitutes local Auth tables and removes the pgcrypto extension command. It never targets hosted Supabase.
