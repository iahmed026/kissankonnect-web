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

## Urdu dashboard assistant setup

Apply `supabase/migrations/20261203001800_farmer_assistant.sql` to the target database before starting the updated API. Set `GEMINI_API_KEY` and `GEMINI_ASSISTANT_MODEL` on the API for Urdu text and dashboard function calling on both dashboards. If the assistant model is blank, it uses `GEMINI_MODEL`, which also configures crop verification. Set `OPENAI_API_KEY` to enable the fallback text provider (`OPENAI_ASSISTANT_MODEL`, default `gpt-4.1-mini`) and live voice (`OPENAI_REALTIME_MODEL`). Live voice sends microphone audio to OpenAI over WebRTC and requires a secure origin and microphone permission. Deploy the frontend and Express API together so the assistant can reach the new confirmation endpoint.

- Set `FARMER_OPEN_METEO=true` once your Open-Meteo usage is configured. Forecasts use a named district or rounded listing coordinates and show when they were retrieved.
- Set `FARMER_MARKET_RATES_URL` to an HTTPS JSON feed administered by your team. Supply an array of records with `crop` (`wheat`, `rice`, or `maize`), `market`, `date` (`YYYY-MM-DD`), `source`, `unit` (`kg` or `maund`), and `price` as a decimal PKR string. Each record may include an HTTPS `url` for the source.
- Set `FARMER_SUPPORT_URL` to a verified HTTPS JSON feed. Supply an array of records with `title`, `date` (`YYYY-MM-DD`), `eligibility`, `source`, and an HTTPS `url`. Optional fields are `district` and `deadline` (`YYYY-MM-DD`).

Farmers can fill or correct the crop form and confirm publication of an eligible draft. The confirmation expires after two minutes and binds the signed-in farmer to the exact listing snapshot. If the request also asks for an officer inspection, successful publication opens that crop’s inspection form. Buyers can apply marketplace filters and fill an offer form for a published listing. Offer submission uses the dashboard’s confirmation and existing stock checks. Both roles can open their authorized sections and see their own offer, agreement and notification records.

OpenAI API billing must be enabled separately. The server issues a 60-second ephemeral key for each voice connection. Set `FARMER_VOICE_SESSIONS_PER_DAY` (default 20, UTC) and `FARMER_VOICE_SESSION_SECONDS` (default 600) to configure the server issuance quota and the app’s automatic call timeout.

Run `npm run typecheck`, `npm run test:integration`, and `npm run test:e2e -- tests/e2e/farmer-assistant.spec.ts`. The integration and browser tests use mocked AI responses. Before production, test actual Urdu recognition, interruptions, and spoken confirmations with Pakistani Urdu speakers on desktop and mobile. Where the browser has no Urdu speech voice, use the live voice session to hear replies.

The assistant currently covers navigation, record lookup, buyer filtering and offer drafts, farmer listing drafts and publication. The existing screens handle photo capture, physical inspection requests, negotiations, agreements, delivery, payments, reviews, and complaints. A universal form controller and resumable transaction workflows are still pending.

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

