# Implementation status

The repository contains a React application, Express API, PostgreSQL migrations for Supabase, the original prototype and extracted artwork, automated tests, and setup and API documentation. Four roles share one backend. The main path covers registration, inspector approval, crop publication, professional inspection, offer negotiation, two-party agreement acceptance, external payment confirmation, receipts, ratings and disputes.

## Verified locally

| Check | Result |
| --- | --- |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm run test` | 13 tests passed |
| `npm run test:integration` with `KK_TEST_PDF=1` | Passed against temporary PGlite and the actual Express routes using separate session cookies. Gemini and Storage were mocked |
| `npm run build` | Passed. Rollup reported two upstream Zod annotation notices |
| `npm run test:e2e` | 2 browser tests passed with API mocks for Urdu mobile layout and role redirection |
| `npm audit` | 0 known vulnerabilities reported |
| Urdu PDFs | Agreement, receipt and inspection report samples rendered and visually inspected |

## Configuration and remaining work

Hosted Supabase, real Storage and real Gemini were not exercised. Set the credentials locally and apply the migrations to a dedicated development project before testing provider behavior. Production validation also requires a full PostgreSQL contention run, browser voice testing, and verification of notification streams through the chosen proxy and connection pool.

The project has not met every item in the full brief. Remaining workflows include discounted inspection batches, officer report drafts and versioned corrections, broader account/profile editing and settings, authenticated AI summaries and buyer offer preparation, and full cross-device browser automation. [The feature matrix](FEATURE_MATRIX.md) has feature-by-feature status.

The browser and backend start at `http://localhost:5173` and `http://localhost:4000/api` by default. See [Windows instructions](README.md) and [Supabase setup](SUPABASE_SETUP.md).

