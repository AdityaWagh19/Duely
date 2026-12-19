# Duely — Progress Tracker

> Live status document. Update at every phase boundary or significant change.

**Last updated:** 2026-12-19
**Current phase:** Phase 3 complete (client foundation, 19 Vitest tests, production build passing) → **starting Phase 4** (core product UI)
**Overall status:** In progress — Atlas connected for live runs; C3–C5 consolidated into one genuine Code0 review at the end (developer direction)

---

## 1. Phase tracker

| Phase | Scope | Status | Notes |
|---|---|---|---|
| 0 | Review, specification, planning | **Done** | Docs rewritten, plans created, repo initialized and connected to `origin` |
| 1 | Backend foundation: auth + subscription CRUD | **Done** | Code + tests; **Code0 C1** verified (per-user API rate limit, HS256-only JWT verify, page cap) and recorded in `CODE0_USAGE.md`; 126 passing |
| 2 | Analytics, budgets, renewal engine, notifications | **Done** | Services, routes, cron job, lazy/forced refresh wiring and tests complete; **Code0 C2** review verified with fixture/edge-case tests and recorded in `CODE0_USAGE.md`; 199 passing |
| 3 | Frontend foundation: design system, auth, app shell | **Done** | Vite + React 18 client, Dock CSS tokens/styles, API client, Auth/Toast contexts, auth pages, guards, AppLayout, Vitest 19 passing + production build ✓ |
| 4 | Core product UI: dashboard, subscriptions, budgets, notifications, settings | **In progress** | Pages + chart/budget components + notification bell next |
| 5 | CSV import/export (backend + UI) | Not started | CSV service, routes, tests + page |
| 6 | QA, docs, release readiness | Not started | Final review, coverage, Vercel artifacts (`api/index.js`, `vercel.json`), seed, browser verification |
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

---

## 3. Pending work (next actions)

1. Phase 4 (in progress): dashboard, subscriptions table + add/edit/delete modals, budgets grid, notification bell, import/export page UI (wired to API in Phase 5), settings, plus `SpendByCategoryChart` and `BudgetProgress` components.
2. Phase 5: CSV parsing service, import/export endpoints + tests (unit `csvRows` + integration), import/export page wiring + template.
3. Phase 6: QA, full server coverage check, consolidated genuine Code0 review (C3–C5) with independent verification, documentation/README, Vercel artifacts (`api/index.js`, `vercel.json`), live seed + browser verification on Atlas.
4. Phase 7 (optional): deploy to Vercel once credentials/access are provided.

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
| Server unit tests (money, dates, budget, renewal rolling/wording, cron wiring, rate limiter) | In progress | 2026-12-19 | money (incl. budget thresholds), dates, renewal helpers, renewal-job wiring and rate limiter pass; CSV rows pending Phase 5 |
| Server integration tests (auth, subscriptions, analytics, budgets, notifications, renewals, scheduler, CSV) | In progress | 2026-12-19 | Auth, subscriptions, analytics (incl. fixture/edge cases), budgets, notifications, renewals and scheduler endpoint pass — 199 tests across 12 suites total; CSV pending Phase 5 |
| Client unit tests (Vitest: formatting/errors) | Passing | 2026-12-19 | 19 tests across 2 files (`format.test.js`, `errors.test.js`) |
| Client production build | Passing | 2026-12-19 | `npm run build` succeeds (~253 kB JS, ~31 kB CSS before gzip) |
| Browser / E2E verification against real DB | Not started | — | Atlas configured in `server/.env`; run against the seeded DB in Phase 6 |
| Coverage target (≥ 70% services/middleware/utils) | Interim check ✓ | 2026-12-19 | 91.4% statements overall; services 95.0%, middleware 78.5%, utils 96.5%; final check after Phase 5 CSV tests |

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
