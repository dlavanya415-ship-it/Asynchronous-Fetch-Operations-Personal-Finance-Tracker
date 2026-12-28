# Clearledger — Personal Finance Tracker

A React, TypeScript, and Vite application demonstrating resilient asynchronous external API orchestration alongside a deterministic, client-side ledger indexing **70,000 transactions** with strict sanitization, React Error Boundaries, and measured timing budgets.

## Quick Start

Run the full type-check, test suite, production build, and local preview server with one command:

```bash
./run.sh
```

Or execute individual commands:

```bash
npm run dev      # Start development server on port 3000
npm run lint     # TypeScript type-check (tsc --noEmit)
npm test         # Run Vitest unit, edge-case, fallback, and timing-budget tests
npm run build    # Build production bundle into dist/
npm run preview  # Serve dist/ locally
```

## Externalized Configuration

Environment variables are defined in `.env.development` and `.env.production`, documented in `.env.example`, and parsed, clamped, and validated in `src/config/env.ts`.

| Variable | Dev Default | Prod Default | Purpose |
| --- | --- | --- | --- |
| `VITE_APP_ENV` | `development` | `production` | Environment label displayed in UI |
| `VITE_DATASET_SIZE` | `70000` | `70000` | Number of deterministic ledger rows (clamped `100..250000`) |
| `VITE_PAGE_SIZE` | `25` | `25` | Initial paginated rows per page (clamped `5..200`) |
| `VITE_MAX_QUERY_LENGTH` | `64` | `64` | Maximum allowed search query length (clamped `8..256`) |
| `VITE_FETCH_TIMEOUT_MS` | `2500` | `3000` | Per-attempt `AbortController` timeout in ms |
| `VITE_FETCH_MAX_RETRIES` | `2` | `2` | Bounded retry attempts on retryable failures (max `5`) |
| `VITE_FETCH_BASE_BACKOFF_MS` | `250` | `300` | Base exponential backoff delay in ms (capped at `4000 ms`) |
| `VITE_WEATHER_API_URL` | Open-Meteo HTTPS URL | Open-Meteo HTTPS URL | Weather context endpoint |
| `VITE_FX_API_URL` | Frankfurter HTTPS URL | Frankfurter HTTPS URL | Foreign exchange context endpoint |
| `VITE_ALLOWED_API_HOSTS` | `api.open-meteo.com,api.frankfurter.app` | `api.open-meteo.com,api.frankfurter.app` | Strict HTTPS hostname allowlist |
| `VITE_SEED_BUDGET_MS` | `1500` | `1500` | Seed timing budget checked in UI and Vitest |
| `VITE_QUERY_BUDGET_MS` | `150` | `150` | Query timing budget checked in UI and Vitest |

## Measured Timings

Measured with Node.js / `tsx` against the seeded 70,000-transaction `LedgerStore` (`seed = 20261228`, 730-day window):

| Operation | Measured Time | Budget | Result |
| --- | --- | --- | --- |
| Seed & index 70,000 rows (`seedMs`) | `115.28 ms` | `1500 ms` | Within budget (~13x headroom) |
| Full scan + aggregate + page 1 (`allQueryMs`) | `38.77 ms` | `150 ms` | Within budget |
| Filtered search (`whole foods`, `Groceries`, 2026, 1,976 matches) | `14.74 ms` | `150 ms` | Within budget |
| Full scan + sort by `amount_desc` | `54.28 ms` | `150 ms` | Within budget |
| Exact transaction ID lookup (`TX-000042`) | `3.41 ms` | `150 ms` | Within budget |

*Optimization note:* The initial `TX-` ID scan allocated formatted ID strings for all 70,000 rows (`127.86 ms`). Adding exact 6-digit regex-to-index integer matching reduced exact ID lookups to `3.41 ms`.

Vitest suite execution: **2 test files, 19 tests passed** (`src/__tests__/asyncApiClient.test.ts` and `src/__tests__/ledgerStore.test.ts`).

## Design Notes

- **Resilient Async Fetch (`src/services/asyncApiClient.ts`)**:
  - Executes weather and FX requests concurrently via `Promise.allSettled` so one failing upstream never blocks the other.
  - Wraps each attempt in a dedicated `AbortController` timeout and forwards caller abort signals so unmounted React views cancel pending requests cleanly.
  - Retries only transient failures (`408`, `429`, `5xx`, network failures, timeouts) with capped exponential backoff and bounded jitter.
  - Short-circuits immediately (without burning retries) on allowlist rejections, non-retryable `4xx` responses, and schema validation failures.
  - Validates JSON responses structurally and numerically before rendering; falls back to deterministic cached snapshot cards on any failure.
  - Tracks exact `attemptsMade`, `latencyMs`, `errorCode`, and safe user-facing status notes per card.
- **High-Scale Ledger Store (`src/services/ledgerStore.ts`)**:
  - Uses a Structure-of-Arrays (SoA) layout backed by typed arrays (`Uint16Array`, `Int32Array`, `Uint8Array`) and a deterministic `mulberry32` PRNG.
  - Stores monetary values in integer cents (`Int32Array`) to prevent floating-point drift across 70,000-row aggregations.
  - Runs an O(N) counting sort by day bucket during seeding to maintain `orderByDateDesc`, making newest-first and oldest-first scans linear with zero per-query sort cost.
  - Precomputes lowercase search blobs per row so text queries avoid allocating lowercase copies of 70,000 strings on each filter change.
  - Sanitizes search input via `sanitizeQuery()` (strips C0/C1 control and zero-width characters, collapses whitespace, trims, clamps to `maxQueryLength`).
- **Component & Resilience Architecture (`src/components/*`)**:
  - `ErrorBoundary` isolates the root app, KPI summary, External Context panel, and Transaction table with safe recovery actions.
  - `ExternalContextList` displays live/fallback status clearly with explicit text labels (never color-only signaling) and provides a **Simulate outage** control to test fallback rendering interactively.
  - `KpiCards`, `FilterControls`, and `LedgerTable` enforce tabular numerals (`tabular-nums`), accessible labels, visible focus rings, and empty/loading states.
- **CI Workflow (`.github/workflows/ci.yml`)**:
  - Triggers on every `push` and `pull_request`, caches npm dependencies via `actions/setup-node@v4`, and runs `npm ci`, `npm run lint`, `npm test`, and `npm run build`.

## Security Check

| Control | Implementation | Verification |
| --- | --- | --- |
| HTTPS allowlist | `isAllowedHttpsUrl()` enforces `https:`, forbids embedded credentials (`user:pass@`), and requires an exact hostname match in `VITE_ALLOWED_API_HOSTS`. | Verified in `asyncApiClient.test.ts` (blocks `http://`, foreign hosts, credentialed URLs before `fetch` is called). |
| No secrets in `VITE_*` | `.env.development` and `.env.production` hold only public URLs, numeric limits, and budgets. Server-only secrets remain excluded from `.env.*` client bindings. | Manual audit of `.env.*` and `src/config/env.ts`; `credentials: 'omit'` and `referrerPolicy: 'no-referrer'` set on outbound fetches. |
| XSS-safe rendering | Pure React JSX text rendering across all components. Zero usage of `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or unvalidated external HTML/links. | All API responses are strictly type- and range-validated before mapping to display strings. |
| Safe error states | `SafeFetchError` and `buildSafeErrorMessage()` expose only fixed user-facing messages. `ErrorBoundary` suppresses stack traces and internal error objects. | Verified in `asyncApiClient.test.ts` and `ErrorBoundary.tsx`. |
| Input & export sanitization | `sanitizeQuery()` strips control/zero-width characters and clamps length. CSV export uses `escapeCsvCell()` to neutralize formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`). | Verified in `ledgerStore.test.ts`. |

## Trade-offs Report

1. **Client-side in-memory store vs. backend database**: Seeding 70,000 rows in memory keeps filtering and aggregation sub-60 ms with zero backend latency or external dependencies, but uses browser RAM (~15–25 MB for typed arrays + search blobs) and resets custom session state on reload. For multi-device persistence or datasets above ~250k rows, pagination and aggregation should move server-side or into SQLite/IndexedDB inside a Web Worker.
2. **Main-thread synchronous querying vs. Web Worker**: With SoA typed arrays, typical queries complete in `14–55 ms`, well under frame stutter thresholds for interactive filtering. Very wide sorts or future multi-column joins would benefit from offloading `LedgerStore` to a Web Worker.
3. **Deterministic fallback snapshots vs. stale-while-revalidate caching**: Static baseline snapshots guarantee predictable offline UX and reproducible tests even on a cold cache without localStorage persistence, but can lag behind live FX/weather movements until the upstream recovers.
4. **Full CSV export scope**: The header **Export CSV** action exports the currently rendered paginated slice to avoid blocking the main thread generating multi-megabyte blobs for 70,000 rows. A streaming/worker export can be added if full-ledger downloads are required.
5. **Public API rate limits & CORS**: Open-Meteo and Frankfurter require no API keys and support browser CORS, avoiding secret leakage in client bundles. However, they are subject to public availability and rate limits, which is why strict timeouts, bounded retries, and fallback cards are built in.
