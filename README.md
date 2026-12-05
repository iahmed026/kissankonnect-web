# KissanKonnect

A standalone agricultural marketplace under development. The original prototype is preserved in `KissanKonnect_Frontend.html`. Start the React app through Vite to use the Express backend.

## Windows PowerShell

Use Node.js 24 and npm. If you are using the workspace-local Node runtime created during development, add it to the current PowerShell session:

```powershell
$env:Path = (Join-Path (Get-Location) '.tools/node-v24.11.1-win-x64') + ';' + $env:Path
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:5173. The API listens on http://localhost:4000/api. Vite proxies API requests so browsers use one origin. Restart the API after changing `.env`.

Follow [Supabase setup](SUPABASE_SETUP.md) to enable database-backed features and provision the first administrator.

## Repository

```text
apps/web/               React app, styling, original artwork and Vite configuration
apps/api/               Express API and administrator provisioning
packages/shared/        Shared account and crop validation
supabase/migrations/    PostgreSQL schema and private bucket configuration
tests/                  Unit, isolated database integration and browser smoke checks
docs/                   API reference
```

## Verification commands

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test
npm.cmd run test:integration
npm.cmd run build
npm.cmd exec playwright install chromium
npm.cmd run test:e2e
```

The integration suite starts an isolated PGlite database with actual migrations and Express routes. Supabase Storage and Gemini fixture responses are restricted to the test process. Set `$env:KK_TEST_PDF='1'` after installing Chromium to include PDF generation and authorization. For the workspace-local Chromium installation, set `$env:PLAYWRIGHT_BROWSERS_PATH=(Join-Path (Get-Location) '.tools/playwright')`.

See [implementation status](IMPLEMENTATION_STATUS.md) for resulting checks and [the feature matrix](FEATURE_MATRIX.md) for coverage.

## Deployment readiness

This implementation is currently incomplete. Before deploying, complete the gaps in the feature matrix, run live provider checks and run concurrency tests against a dedicated PostgreSQL instance. Serve the Vite build and route `/api` through the same HTTPS origin. Set `NODE_ENV=production` and `WEB_ORIGIN` to that exact browser origin. If the API is behind a proxy, set `TRUST_PROXY` to the trusted proxy address or CIDR and verify that forwarded client IPs reach the login limiter. Allow unbuffered streaming for `/api/notifications/events` and use a PostgreSQL direct or session-pooler connection for LISTEN/NOTIFY. Use an isolated staging database, a restricted API database role, and verify restore procedures for both database and private storage.

