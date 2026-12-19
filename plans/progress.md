# Duely — Progress Tracker

> Live status document. Update at every phase boundary or significant change.

**Last updated:** 2026-12-19
**Current phase:** Phase 5 complete (core product UI + CSV import/export implemented and tested) → **starting Phase 6** (QA, docs, release readiness)
**Overall status:** In progress — Atlas connected for live runs; C3–C5 consolidated into one genuine Code0 review at the end (developer direction); browser/E2E verification pending

---

## 1. Phase tracker

| Phase | Scope | Status | Notes |
|---|---|---|---|
| 0 | Review, specification, planning | **Done** | Docs rewritten, plans created, repo initialized and connected to `origin` |
| 1 | Backend foundation: auth + subscription CRUD | **Done** | Code + tests; **Code0 C1** verified (per-user API rate limit, HS256-only JWT verify, page cap) and recorded in `CODE0_USAGE.md`; 126 passing |
| 2 | Analytics, budgets, renewal engine, notifications | **Done** | Services, routes, cron job, lazy/forced refresh wiring and tests complete; **Code0 C2** review verified with fixture/edge-case tests and recorded in `CODE0_USAGE.md`; 199 passing |
| 3 | Frontend foundation: design system, auth, app shell | **Done** | Vite + React 18 client, Dock CSS tokens/styles, API client, Auth/Toast contexts, auth pages, guards, AppLayout, Vitest 19 passing + production build ✓ |
| 4 | Core product UI: dashboard, subscriptions, budgets, notifications, settings | **Done** | Dashboard, Subscriptions, Budgets, Settings pages; chart/budget/notification components; client tests 47 passing + production build passing (before Phase 5); browser QA scheduled in Phase 6 |
| 5 | CSV import/export (backend + UI) | **Done** | CSV parse/validate/import/export service, multer routes, 59 CSV tests (server total 258 passing, 14 suites), ImportExportPage, template CSV; client tests 61 passing + build passing; browser QA scheduled in Phase 6 |
| 6 | QA, docs, release readiness | In progress | Final review, coverage check, Vercel artifacts (`api/index.js`, `vercel.json`), seed, browser verification, combined Code0 C3–C5 |
| 7 | Deployment on Vercel (optional) | **Blocked** | Requires developer's Vercel + Atlas accounts/credentials; artifacts built in Phase 6 |

---

## 2. Completed work

### Phase 0
- Read and audited original `DUELY_MASTER_DOC.md` and `DESIGN.md`.
- Identified and corrected: design-file role/path conflicts, CTA-color contradictions in the style reference, missing semantic/status/chart tokens, `date-fns` local-time month arithmetic risk, `PATCH` vs `PUT` update semantics, CSV round-trip gaps (missing `autoRenew`/`notes`), stale relative notification wording, free-tier cron gap (lazy refresh), ambiguous budget threshold rounding, unknown-category CSV handling, notification lifecycle on subscription changes, query/sort parameter definitions, register auto-login decision, `CODE0_LOG.md` vs `CODE0_USAGE.md`.
- Rewrote `DUELY_MASTER_DOC.md` as the main specification; rewrote `DESIGN.md` as technical design + Dock-adapted UI design system.
- Created `plans/README.md`, `plans/IMPLEMENTATION_ROADMAP.md`, `plans/progress.md`.
- Initialized git repository (baseline commit of original docs), connected `origin` to `https://github.com/AdityaWagh19/Duely.git`.
- Set git author to `Aditya Wagh <157970286+AdityaWagh19@users.noreply.github.com>`; rewrote both commits and force-pushed.
- Added Vercel deployment approach (single project: SPA + serverless Express API via `api/index.js` + `vercel.json`, MongoDB Atlas, `CRON_ENABLED=false`, lazy refresh primary, optional `CRON_SECRET` cron endpoint) to `DUELY_MASTER_DOC.md`, `DESIGN.md` and roadmap Phases 6–7.

### Phase 1 (implementation complete, pending Code0 C1)
- Server scaffold: `config/env.js` (validated env, Vercel-aware cron default), `config/db.js` (cached connection promise for serverless reuse), `app.js` (helmet, CORS allowlist, 100 kB JSON limit, `/api/v1`), `server.js` (fail-fast start, graceful shutdown).
- Utils: `AppError`, `asyncHandler`, UTC `dates.js` (date-only parsing/formatting, `addMonthsUTC` with month-end clamping, no local-time dependency), `money.js` (`toMonthly`, `round2/roundTo`, `classifyBudget` with 6-dp ratio guard), `serialize.js`, `constants.js`.
- Models: User, Subscription, Budget, Notification with validation and indexes (unique notification idempotency key, unique budget per user/category).
- Middleware: `auth` (JWT verify, token-expired distinction, user load), `validate` (Zod strict params/query/body, field-level details), `rateLimit` (auth 20/15 min, skipped in tests), `notFound`, `errorHandler` (AppError, Zod, Mongoose validation/cast, duplicate key, body-parser, Multer, JWT, generic 500).
- Auth: register (201, auto-session, duplicate email 409 race-safe), login (generic 401, dummy-hash timing mitigation), `GET`/`PATCH /auth/me`, bcrypt cost 10, JWT HS256.
- Subscriptions: create, list (search with escaped regex, category/status filters, 8 sort options, pagination), get one, partial PATCH (clears nullable text), delete; strict user scoping everywhere.
- Tests: Jest + Supertest + `mongodb-memory-server` (global setup; data dir in `D:\Duely\.tmp` due to low disk on C:, WiredTiger cache capped at 0.25 GB). Initially 121 tests across 4 suites.
- **Code0 C1 completed** (2026-12-19, commit `a72d386`): auth-flow walkthrough plus security review; independently verified and fixed 3 findings with regression tests — per-user API rate limit (300/15 min on subscriptions), HS256-only JWT verification, pagination page cap 1000. Full record in `CODE0_USAGE.md`; suite now 126 tests across 5 suites.
- **Live database:** `server/.env` configured (git-ignored) with the developer's MongoDB Atlas URI (database `duely`); connection and `admin().ping()` verified. Tests continue to use the in-memory server.

### Phase 2 (implementation complete, pending Code0 C2)
- `services/analytics.service.js`: `getSummary` and `getCategorySpend`/`getByCategory` aggregation pipelines (manual `ObjectId` cast, active-only, cycle normalization via `$switch` + `$divide`, rounding only at output, raw values kept for budget classification); `getUpcoming` window `[todayUTC, todayUTC + days]` inclusive sorted ascending with `daysUntil`.
- `services/budget.service.js`: `listWithStatus` (canonical category order, active spend, 6-dp ratio guard in `classifyBudget`, `percentUsed`), `upsert` with duplicate-key retry for concurrent first writes, `remove` (404 when missing).
- `services/renewal.service.js`: `sweepUser` (past auto-renew rolled by cycle months with 1,200-iteration guard; past non-auto-renew cancelled + notifications removed; inclusive `alertDays` window; notification upsert preserving `readAt` and ignoring concurrent `11000`), `sweepAll` (per-user error isolation), `ensureFreshForUser` (per-user per-UTC-day throttle set pruned beyond 5,000 entries, in-flight promise sharing, forced refresh after mutations).
- `services/notification.service.js`: latest 50 unread-first list with total `unreadCount`, idempotent read-preserving `markRead`, `markAllRead` returning `{ updated }`, `deleteForSubscription`.
- Routes/controllers/schemas: `/analytics/summary|by-category|upcoming` (`days` 1–90 default 30), `/budgets` + `PUT|DELETE /budgets/:category`, `/notifications` + `PATCH /notifications/:id/read` + `POST /notifications/read-all`, `GET|POST /internal/cron/renewals`. All authenticated routers apply `auth, userApiLimiter`; resource ids validated with Zod before querying.
- Cron: `jobs/renewal.job.js` schedules `sweepAll` with `node-cron` in UTC only when `CRON_ENABLED=true`; `server.js` starts it and stops it during graceful shutdown. `/internal/cron/renewals` returns `404` when `CRON_SECRET` is unset, `401` on missing/wrong Bearer or `x-cron-secret` (SHA-256 + `timingSafeEqual`), and `200` with `{ rolled, cancelled, notified, users }` on success.
- Lifecycle wiring: subscription create/update trigger forced refresh; update/delete remove that subscription's alerts first; `PATCH /auth/me` forces refresh when `alertDays` changes; read endpoints (`analytics/*`, `GET /budgets`, `GET /notifications`) lazy-refresh through `ensureFreshForUser`.
- Tests added: unit `renewal.test.js` (message wording, rolling/month-end/multi-cycle) and `renewalJob.test.js` (disabled/invalid/scheduled UTC task); integration `analytics.test.js`, `budgets.test.js`, `notifications.test.js`, `renewals.test.js` (fixed-clock sweep rules, throttle/force, concurrency, API lifecycle) and `cron.test.js` (404/401/200, GET/POST auth headers, idempotency, multi-user). Initially **196 tests passing across 12 suites**; interim coverage 91.4% statements (services 95.0%, middleware 78.5%, utils 96.5%).
- **Code0 C2 completed** (2026-12-19, verification commit `9818c54`): Code0 reviewed the analytics aggregation pipelines, upcoming-window logic and edge cases, producing a five-subscription mixed-cycle fixture without reporting defects. The assistant independently hand-calculated the fixture (`{ monthlyTotal: 2449.99, yearlyProjection: 29399.88, activeCount: 5 }`; Cloud 1200, Dev Tools 999.99, Design 100, Analytics 100, Communication 50) and added regression tests for the fixture, inactive-only accounts, string vs ObjectId user ids and maximum costs (1e9). Scratch `fixture_test.json` removed. Full record in `CODE0_USAGE.md`; suite now **199 tests across 12 suites**, all passing.

### Phase 3 (complete)
- Client scaffold in `client/`: ESM + Vite 6.4.6 + React 18.3 + React Router 6 + Axios + Recharts + `@fontsource-variable/inter`; scripts `dev`, `build`, `preview`, `test` (Vitest); `.env.example`; `index.html` + favicon.
- Dock design system in four plain-CSS layers: `tokens.css` (all color/type/spacing/radius/shadow/chart tokens from `DESIGN.md` §12.10 plus semantic extensions), `base.css` (reset, focus-visible ring, skip link, reduced-motion support), `components.css` (buttons, forms, cards, metric cards, badges, category tags, responsive tables, native `<dialog>` modal + confirm dialog, toasts, empty/error states, page header, pagination, progress), `layout.css` (brand, navbar, user menu, mobile navigation sheet, page container, auth split layout, loader, not-found).
- API layer: `api/client.js` (Axios baseURL, Bearer token interceptor, 401 `duely:unauthorized` event excluding login/register attempts), `auth.api.js`, `subscriptions.api.js`, `analytics.api.js`, `budgets.api.js`, `notifications.api.js`, `csv.api.js`.
- Utilities: `utils/format.js` (`formatMoney` per-currency with whole/fractional rules, timezone-safe `formatDateOnly`, UTC `formatLongDate`/`formatDateTime`, `relativeDueLabel`, `initials`), `utils/errors.js` (`getApiError` envelope normalizer, prototype-safe `fieldErrors`), `utils/constants.js`.
- Contexts: `AuthContext` (localStorage `duely.token`, bootstrap via `GET /auth/me`, login/register/logout/updateUser, unauthorized-event cleanup + redirect), `ToastContext` (queue, 4.5 s auto-dismiss, dismissible, `aria-live="polite"`).
- Components: `Icon` (inline monoline SVG set), `Brand`, `Modal` (native `<dialog>`, backdrop/Escape/close, pending lock), `ConfirmDialog`, `StatusBadge`, `CategoryTag`, `EmptyState`, `Spinner`, `Skeleton`, `PageHeader`, `Pagination`, `ToastRegion`, `NotificationBell` placeholder, `Protected`/`PublicOnly` guards with full-page loader and `from` redirect.
- Pages/layouts: `AuthLayout` (split brand panel + mobile header strip), `LoginPage`, `RegisterPage` (client validation, server field errors, pending states, autocomplete), `AppLayout` (sticky navbar, pill nav links, user menu with Settings/Log out, mobile hamburger sheet, skip link), `NotFoundPage`, and Phase 4/5 placeholder pages for Dashboard, Subscriptions, Budgets, Import & Export and Settings.
- Tests: Vitest (`src/tests/format.test.js`, `src/tests/errors.test.js`) — **19 tests passing across 2 files**; `npm run build` succeeds (bundle ~253 kB JS / 31 kB CSS before gzip). Browser verification scheduled with Phase 6 QA.

### Phase 4 (implementation complete, browser QA pending Phase 6)
- Dashboard (`DashboardPage`, `MetricCard`, `SpendByCategoryChart`): parallel summary/upcoming/category/budget loading, onboarding hero for empty accounts, metric cards, lazily loaded Recharts donut (`React.lazy` dynamic import inside `Suspense`) + legend, upcoming renewals list, budgets-at-a-glance; loading skeletons, error/retry.
- Subscriptions (`SubscriptionsPage`, `SubscriptionTable`, `SubscriptionForm`): URL-driven search/filter/sort/pagination, responsive table-to-cards layout, add/edit modal (`?new=1` deep link opens add modal then clears the param), delete confirmation with last-row-of-page fallback, validation errors mapped to fields.
- Budgets (`BudgetsPage`, `BudgetForm`, `BudgetProgress`): eight canonical category cards combined with live spend, set/edit modal (locked category when editing) and remove confirmation; status badge/bar always render with accessible progressbar attributes.
- Notifications (`NotificationBell`): 60 s polling, refresh on open, unread badge, mark one/all read, outside-click/Escape/route-change close, mobile sheet positioning.
- Settings (`SettingsPage`): read-only email, name/currency/alert-window form with dirty-state save, inline field errors, AuthContext update.
- Utilities `utils/subscription.js` (form values/payload/validation/query helpers), `utils/profile.js`; extended `utils/format.js` (`formatPercent`, `isValidDateOnly`, `daysUntilDateOnly`); modal focus (`[data-autofocus]`) and body scroll lock; icon additions.
- Styling in `components.css` / `layout.css` using tokens only (grep confirms no raw color literals outside `tokens.css`).
- Tests: **47 Vitest tests passing across 4 files** (`format`, `errors`, `subscription`, `profile`); `npm run build` passes (main ~306 kB JS / 97 kB gzip + lazy chart chunk, CSS ~44 kB). Browser verification deferred to Phase 6 QA.

### Phase 5 (implementation complete, browser QA pending Phase 6)
- Server CSV service `services/csv.service.js`: `csv-parse/sync` with BOM handling, trimmed case-insensitive headers, unknown columns ignored, duplicate/missing headers rejected, row numbering including header, free column order, per-row validation mirroring subscription rules (plain decimal cost 0–1e9, strict calendar dates, canonical enums, defaults for empty optional cells, length limits), wrong-column-count rows reported individually, limits 1 MB / 500 rows; all-file validation before `insertMany(..., { ordered: false })`; forced `ensureFreshForUser(userId, { force: true })` after import; export with canonical columns, oldest-first, UTF-8 BOM, RFC 4180 quoting, `'`-prefixing for formula-leading text cells, plain-decimal formatting for very small costs so exports re-import cleanly.
- Routes/controllers: `POST /api/v1/import/csv` (auth, per-user API limiter, multer memory storage with 1 MB limit, `.csv` filename + CSV-compatible MIME allowlist, missing file 400) and `GET /api/v1/export/csv` (auth, limiter, `text/csv; charset=utf-8`, attachment filename `duely-subscriptions-YYYY-MM-DD.csv`); auth applied per route so unknown routes still return 404.
- Tests: `tests/unit/csv.test.js` (47 tests: parsing, defaults, quoting/BOM/CRLF, ordering, row/whole-file errors, formula escaping, plain-decimal small costs) and `tests/integration/csv.test.js` (12 tests: valid import, defaults/enums, partial success with exact rows, all-invalid, whole-file 400s, missing/wrong files, MIME/extension, 1 MB → 413, forced renewal refresh + alerts, export headers/BOM/oldest-first/isolation, export → import round-trip). **59 CSV tests**; full server suite **258 passing across 14 suites**; coverage 93.42% statements (services 95.59%, middleware 82.24%, utils 96.51%).
- Client: `utils/importExport.js` (file validation, file-size formatting, import summary copy, blob download trigger, canonical columns), `ImportExportPage` (accessible dropzone picker with drag/drop + keyboard focus ring, template download link, disabled/pending import button, inline/API error handling, live-region import report with stat cards, note and failed-rows table, View subscriptions link; Export card with column details and blob download + toast), `public/duely-import-template.csv` (canonical header + two valid example rows), `arrow-right` icon, responsive token-only CSS.
- Client tests: `importExport.test.js` (validation cases, size formatting, summary tones/copy, download cleanup, template integrity); **61 Vitest tests passing across 5 files**; `npm run build` passes (main ~316 kB JS / 100 kB gzip + lazy chart chunk, CSS ~51 kB / 9.1 kB gzip); template present in `dist/`.

---

## 3. Pending work (next actions)

1. Phase 6: QA and coverage check, browser/E2E verification of all core workflows and mobile width with screenshots, Vercel artifacts (`api/index.js`, `vercel.json`), seed script pass, README/docs, consolidated genuine Code0 review (C3–C5) with independent verification, clean-clone check, commit/push.
2. Phase 7 (optional): deploy to Vercel once credentials/access are provided.

---

## 4. Blocked tasks and inputs required from developer

| Input / decision | Why it is needed | Status |
|---|---|---|
| `MONGODB_URI` in `server/.env` (Atlas connection string or local MongoDB) | Running the seeded app against a real database, browser E2E verification, screenshots; also required as the Vercel env var on deploy | **Resolved** — Atlas URI configured in `server/.env` (git-ignored); `ping` verified on database `duely` |
| Vercel account/project access (when ready to deploy) | Phase 7 live demo on Vercel (single project: SPA + serverless API) | Optional; not requested yet |
| MongoDB Atlas cluster + DB user | Production database for the Vercel deployment | Optional; not requested yet |
| Code0 participation at checkpoints C1–C5 | Required AI-assisted development activities; results must be genuine and verified | **C1 and C2 completed** (2026-12-19); per developer direction, C3–C5 are consolidated into **one genuine Code0 review session at the end** (Phase 6), with independent assistant verification/testing in the meantime. Only what Code0 actually does is recorded. |
| GitHub push authorization | Push commits to `origin` (`AdityaWagh19/Duely`) | Available via authenticated `gh` CLI (account `AdityaWagh19`) |
| Deployment accounts/credentials (Render, Vercel, Atlas) | Phase 7 live demo only; optional | Not requested yet |
| Git author identity | Resolved: repo-local config set to GitHub identity `Aditya Wagh <157970286+AdityaWagh19@users.noreply.github.com>`; earlier commits rewritten and force-pushed |
| Environmental note | Environment workaround | Resolved/ongoing: `C:` drive was nearly full (pagefile/commit pressure) → cleared npm download cache (freed ~2.3 GB), moved test MongoDB data dir to `D:\Duely\.tmp` and capped WiredTiger cache at 0.25 GB. Do not store test data on `C:`. |
| 5 | Deployment target | Decided: Vercel single project (SPA + serverless Express API via `api/index.js`) + MongoDB Atlas; lazy renewal refresh is primary on serverless, optional secret-protected cron endpoint for Vercel Cron. Details in `DESIGN.md` §3.6 and roadmap Phase 7 |

---

## 5. Known issues and open decisions

| # | Item | Status / resolution |
|---|---|---|
| 1 | Original design file was a marketing-site style reference named "Dock", not an app/technical design | Resolved: `DESIGN.md` is now technical design + adapted Dock design system for app screens |
| 2 | Source style guide contradicted itself on whether cobalt is the CTA color | Resolved: cobalt `#0068f9` is the single filled action color |
| 3 | No local MongoDB service installed on this machine | Tests use `mongodb-memory-server`; live run needs developer-provided URI/local install |
| 4 | Node installed is 22.7 LTS instead of 20 LTS | Accepted: Node 20+ required; avoid Vite versions that require Node ≥ 22.12 |

---

## 6. Testing status

| Area | Status | Last run | Notes |
|---|---|---|---|
| Server unit tests (money, dates, budget, renewal rolling/wording, cron wiring, rate limiter, CSV parsing/export) | Passing | 2026-12-19 | All unit suites pass; CSV unit suite (47 tests) covers parsing, defaults, escaping, limits and plain-decimal round trip; full suite 258 tests / 14 suites |
| Server integration tests (auth, subscriptions, analytics, budgets, notifications, renewals, scheduler, CSV) | Passing | 2026-12-19 | All suites pass including CSV import/export, round trip, forced refresh, MIME/extension, 1 MB → 413, row-number reporting: **258 tests across 14 suites** |
| Client unit tests (Vitest: formatting, errors, subscription/profile helpers, import/export helpers) | Passing | 2026-12-19 | **61 tests across 5 files** (`format`, `errors`, `subscription`, `profile`, `importExport`) |
| Client production build | Passing | 2026-12-19 | `npm run build` succeeds (~316 kB JS / 100 kB gzip + lazy chart chunk, ~51 kB CSS / 9.1 kB gzip); template copied to `dist/` |
| Browser / E2E verification against real DB | Not started | — | Atlas configured in `server/.env`; run against the seeded DB in Phase 6 |
| Coverage target (≥ 70% services/middleware/utils) | Interim check ✓ | 2026-12-19 | 93.42% statements overall; services 95.59%, middleware 82.24%, utils 96.51%; CSV service 96.47% statements |

---

## 7. Code0 activities

| # | Category | Planned task | Status | Recorded in `CODE0_USAGE.md` |
|---|---|---|---|---|
| C1 | Review & understanding | Explain auth flow; review auth/Subscription backend for security & validation gaps | **Completed** (2026-12-19) | Yes — `CODE0_USAGE.md` (C1) |
| C2 | API creation + DB integration | Analytics aggregation pipelines (summary, by-category, upcoming) | **Completed** (2026-12-19) | Yes — `CODE0_USAGE.md` (C2) |
| C3 | Component development | Spend-by-category chart / budget progress components from real API shape + tokens | **Consolidated** into the final Code0 review (Phase 6); assistant self-verifies components with tests/edge cases until then | Pending |
| C4 | Debugging or testing | Real bug debug **or** Jest + Supertest test generation with mutation checks | **Consolidated** into the final Code0 review (Phase 6); assistant writes/verifies CSV + UI tests | Pending |
| C5 | Refactoring / final review (buffer) | Focused backend/UI/codebase review before release | **Consolidated with C3–C4** into one genuine Code0 session after the build is complete | Pending |

Only completed and verified activities are added to `CODE0_USAGE.md`.

---

## 8. Change log

| Date | Change |
|---|---|
| 2026-12-19 | Phase 0 completed: docs rewritten, plans created, repo initialized, `origin` connected. |
| 2026-12-19 | Git author set to GitHub identity; history rewritten and force-pushed. Vercel deployment approach added to `DUELY_MASTER_DOC.md`, `DESIGN.md` and roadmap (Phases 6–7). |
| 2026-12-19 | Phase 1 backend implemented: auth, subscription CRUD, models, middleware, UTC/money utils; 121 tests passing. Environment workaround for low disk/memory (`D:\Duely\.tmp`, cache cap, npm cache cleared). |
| 2026-12-19 | Code0 C1 completed: 3 verified findings fixed with regression tests (per-user API limit, HS256-only JWT verify, page cap 1000); 126 tests passing; `CODE0_USAGE.md` updated; commit `a72d386`. |
| 2026-12-19 | `server/.env` configured with the Atlas URI; live `ping` verified on database `duely`. |
| 2026-12-19 | Phase 2 backend implemented: analytics pipelines/endpoints, budgets, notifications, idempotent renewal engine (cron + lazy/forced refresh), protected scheduler endpoint, lifecycle cascades; 70 new tests added (196 total, 12 suites, all passing; interim coverage 91.4% statements). |
| 2026-12-19 | Code0 C2 recorded: analytics pipeline review + assistant-completed fixture/edge-case verification (`analytics.test.js` additions); 199 tests passing; scratch fixture removed; commit `9818c54`; Phase 2 closed. |
| 2026-12-19 | Phase 3 completed: Vite + React 18 client foundation — Dock tokens/base/components/layout CSS, API client + resource modules, format/error utils, AuthContext + ToastContext, auth pages, guards, AppLayout, NotFound, placeholder pages; 19 Vitest tests passing; production build succeeds. |
| 2026-12-19 | Phase 4 implemented: Dashboard, Subscriptions, Budgets, Settings pages; BudgetProgress, SubscriptionForm, SubscriptionTable, SpendByCategoryChart (lazy), MetricCard, ErrorPanel, NotificationBell work; 47 Vitest tests passing; production build succeeds. Browser QA carried to Phase 6. |
| 2026-12-19 | Phase 5 implemented: CSV server service/routes/controllers (`POST /import/csv`, `GET /export/csv`) with 59 new tests (258 server tests / 14 suites passing, coverage 93.42% statements); ImportExportPage UI, `importExport` utilities/tests, template CSV; client 61 tests passing, production build succeeds. |
