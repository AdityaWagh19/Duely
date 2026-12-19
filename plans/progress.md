# Duely — Progress Tracker

> Live status document. Update at every phase boundary or significant change.

**Last updated:** 2026-12-19
**Current phase:** Phase 1 complete (C1 verified and recorded, 126 tests passing) → **starting Phase 2**
**Overall status:** In progress — Atlas connected for live runs

---

## 1. Phase tracker

| Phase | Scope | Status | Notes |
|---|---|---|---|
| 0 | Review, specification, planning | **Done** | Docs rewritten, plans created, repo initialized and connected to `origin` |
| 1 | Backend foundation: auth + subscription CRUD | **Done** | Code + tests; **Code0 C1** verified (per-user API rate limit, HS256-only JWT verify, page cap) and recorded in `CODE0_USAGE.md`; 126 passing |
| 2 | Analytics, budgets, renewal engine, notifications | **In progress** | Code0 C2 embedded; implementing next |
| 3 | Frontend foundation: design system, auth, app shell | Not started | |
| 4 | Core product UI: dashboard, subscriptions, budgets, notifications, settings | Not started | Code0 C3 embedded |
| 5 | CSV import/export (backend + UI) | Not started | Code0 C4 embedded |
| 6 | QA, docs, release readiness | Not started | Code0 C5 embedded; needs MongoDB URI for live verification; Vercel artifacts (`api/index.js`, `vercel.json`) added here |
| 7 | Deployment on Vercel (optional) | **Blocked** | Requires developer's Vercel + Atlas accounts/credentials; artifacts (`api/index.js`, `vercel.json`) built in Phase 6 |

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

---

## 3. Pending work (next actions)

1. Phase 2 (in progress): analytics, budgets, renewal engine, notifications, cron + lazy refresh, protected scheduler endpoint, tests.
2. **Code0 C2** (analytics aggregation pipelines) once Phase 2 backend is implemented and tested.
3. Phase 3–5 (frontend, CSV) with Code0 C3/C4, then Phase 6 QA/docs/Vercel artifacts and C5.
4. Live-run verification and seed using the configured Atlas database in `server/.env`.

---

## 4. Blocked tasks and inputs required from developer

| Input / decision | Why it is needed | Status |
|---|---|---|
| `MONGODB_URI` in `server/.env` (Atlas connection string or local MongoDB) | Running the seeded app against a real database, browser E2E verification, screenshots; also required as the Vercel env var on deploy | **Resolved** — Atlas URI configured in `server/.env` (git-ignored); `ping` verified on database `duely` |
| Vercel account/project access (when ready to deploy) | Phase 7 live demo on Vercel (single project: SPA + serverless API) | Optional; not requested yet |
| MongoDB Atlas cluster + DB user | Production database for the Vercel deployment | Optional; not requested yet |
| Code0 participation at checkpoints C1–C5 | Required AI-assisted development activities; results must be genuine and verified | Pending — C1 requested after Phase 1 backend is ready |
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
| Server unit tests (money, dates, budget, CSV rows, rate limiter) | In progress | 2026-12-19 | money (incl. budget thresholds), dates and rate limiter pass; CSV rows pending Phase 5 |
| Server integration tests (auth, subscriptions, analytics, budgets, renewals, CSV) | In progress | 2026-12-19 | Auth + subscriptions pass (126 tests total across 5 suites); analytics/budgets/renewals/CSV pending |
| Client unit tests (Vitest: formatting/errors) | Not started | — | |
| Client production build | Not started | — | |
| Browser / E2E verification against real DB | Blocked | — | Needs `MONGODB_URI` |
| Coverage target (≥ 70% services/middleware/utils) | Not started | — | |

---

## 7. Code0 activities

| # | Category | Planned task | Status | Recorded in `CODE0_USAGE.md` |
|---|---|---|---|---|
| C1 | Review & understanding | Explain auth flow; review auth/Subscription backend for security & validation gaps | **Completed** (2026-12-19) | Yes — `CODE0_USAGE.md` (C1) |
| C2 | API creation + DB integration | Analytics aggregation pipelines (summary, by-category, upcoming) | Pending (Phase 2) | No |
| C3 | Component development | Spend-by-category chart / budget progress components from real API shape + tokens | Pending (Phase 4) | No |
| C4 | Debugging or testing | Real bug debug **or** Jest + Supertest test generation with mutation checks | Pending (Phase 5) | No |
| C5 | Refactoring / final review (buffer) | Focused backend/UI review before release | Pending (Phase 6) | No |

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
