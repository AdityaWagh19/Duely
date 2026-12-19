# Duely — Implementation Roadmap

Execution order for building the MVP defined in `DUELY_MASTER_DOC.md` and `DESIGN.md`. Each phase lists its objective, main tasks, technical considerations, dependencies, deliverables and completion criteria. Testing is embedded in every phase.

**Code0 checkpoints** are marked `[Code0 C#]`. At each checkpoint the developer is reminded with a concrete prompt, performs the activity in the VS Code Code0 extension, and the results are independently verified before dependent work continues. Activities are recorded in `CODE0_USAGE.md` only after completion.

> **Checkpoint plan (updated 2026-12-19, developer direction):** C1 (backend security/rate-limit review) and C2 (analytics pipeline review) are completed and recorded. To protect the schedule, **C3, C4 and C5 are consolidated into a single genuine Code0 review session after the build is complete** (Phase 6), covering the UI components, tests/CSV work and final codebase review. The assistant performs and verifies all builds/tests/edge cases independently throughout; Code0 is credited only for what it actually contributes in that final session.

---

## Phase 0 — Review, specification and planning

**Status:** Done

**Objective:** Audit the existing documents, correct genuine issues, synchronize the specification and technical/UI design, and establish an executable plan.

**Tasks**
- Inspect the workspace and read both source documents completely.
- Audit for inconsistencies (design-folder/tech-design conflict, CTA color contradictions, missing semantic/status tokens, `docs/` path mismatches, stale Code0 log references, `date-fns` local-time assumption, subscription update semantics, CSV round-trip gaps, stale notification wording, free-tier cron gap, ambiguous CSV/date/budget edge rules).
- Rewrite `DUELY_MASTER_DOC.md` (scope, features, workflows, requirements, business logic, data, constraints) and `DESIGN.md` (architecture, DB, API, flows, security, errors, decisions, UI design system).
- Create `plans/` (README, roadmap, progress), baseline git repo, connect `origin` to the GitHub repository.
- Initialize `CODE0_USAGE.md` (records appended as activities actually happen).

**Deliverables:** Updated `DUELY_MASTER_DOC.md`, `DESIGN.md`; `plans/README.md`, `plans/IMPLEMENTATION_ROADMAP.md`, `plans/progress.md`; `CODE0_USAGE.md`; `.gitignore`, `.gitattributes`.

**Completion criteria:** Documents are internally consistent (no stale paths/terms), scope and rules are unambiguous, and the roadmap covers every MVP feature.

**Dependencies:** None.

---

## Phase 1 — Backend foundation: auth and subscription CRUD

**Status:** Done

**Objective:** A testable Express API with configuration, error handling, data models, JWT authentication and fully scoped subscription CRUD.

**Main tasks**
1. Scaffold `server/` (package.json scripts, `.env.example`, `config/env.js`, `config/db.js`, `app.js`, `server.js`).
2. Implement middleware: `auth`, `validate`, `rateLimit`, `notFound`, `errorHandler`; utils `AppError`, `asyncHandler`, `serialize`.
3. Implement Mongoose models: `User`, `Subscription`, `Budget`, `Notification` with indexes and validation.
4. Implement `utils/dates.js` (UTC helpers) and `utils/money.js` (`toMonthly`, `round2`, `classifyBudget`) with unit tests.
5. Implement auth: register, login, `GET`/`PATCH /auth/me`, JWT signing/verification, bcrypt hashing, rate limiting.
6. Implement subscription CRUD: list (search/filter/sort/pagination), create, get, partial update, delete; user scoping; notification hooks stubbed only if Phase 2 service is not yet present (avoid dead code — wire full cascades in Phase 2 if needed).
7. Health endpoint.
8. Integration tests for auth and subscriptions (including cross-user 404 and invalid id).
9. `[Code0 C1]` **Review & understanding checkpoint:** developer runs Code0 on the auth flow and subscription backend; findings are independently verified, real fixes applied, and the activity recorded in `CODE0_USAGE.md`.

**Technical considerations**
- CommonJS server; `app.js` must not listen so Supertest and the Vercel serverless entry can import it.
- `config/db.js` exposes `connectDb(uri)` with a cached connection promise on `globalThis` so serverless invocations reuse warm connections; `server.js` remains the long-running entry.
- `env.js` includes optional `CRON_SECRET`; on Vercel (`process.env.VERCEL`) `CRON_ENABLED` defaults to `false`.
- UTC date helpers: `YYYY-MM-DD` in/out, UTC-midnight storage, `addMonthsUTC` with month-end clamping.
- Every query is scoped by `userId`; ObjectId params validated by Zod before querying.
- Auth limiter skipped in `NODE_ENV=test`; tests use `mongodb-memory-server` with a global setup instance.
- Register returns `{ token, user }`; generic login failure message; dummy bcrypt compare for unknown emails.
- No unknown-field leakage: strict Zod schemas, serializers map `_id → id`.

**Dependencies:** Node 20+ and npm (available); npm registry access; Phase 0 spec.

**Deliverables:** Running Express app skeleton, models, schemas, auth + subscription endpoints, unit tests (`money`, `dates`), integration tests (`auth`, `subscriptions`), Jest configuration.

**Testing / completion criteria**
- `npm test` passes for unit + auth + subscription suites.
- Register/login/me flows verified with Supertest, including expired/invalid tokens and duplicate email.
- Subscription list filters/search/sort/pagination verified; malformed id → 400; other user's id → 404.
- `passwordHash` never appears in any response.
- Code0 C1 is completed, verified, and recorded.

---

## Phase 2 — Analytics, budgets, renewal engine and notifications

**Status:** Done (implementation + tests; Code0 C2 review/verification recorded in `CODE0_USAGE.md`)

**Objective:** Server-side business logic for normalized spend, budget status, renewal date normalization and idempotent in-app alerts.

**Main tasks**
1. `analytics.service.js`: summary, by-category aggregation (manual ObjectId cast), upcoming window (1–90 days, default 30, `daysUntil`).
2. Analytics routes/controllers with Zod query validation; ensure-fresh hook on read endpoints.
3. `budget.service.js`: list with live status, upsert by category, delete; routes/controllers with category param validation.
4. `renewal.service.js`: `sweepUser`, `sweepAll`, `ensureFreshForUser` (daily throttle + in-flight de-duplication, forced mode).
5. `notification.service.js`: list (latest 50 unread-first + `unreadCount`), mark read, mark all read; routes/controllers.
6. Subscription create/update/delete and `PATCH /auth/me` (alertDays) wired to notification cleanup + forced refresh.
7. `jobs/renewal.job.js` + `server.js` cron wiring (skipped when `CRON_ENABLED=false`); graceful shutdown.
8. Protected scheduler endpoint `GET|POST /internal/cron/renewals` (404 when `CRON_SECRET` unset, 401 on wrong/missing secret via timing-safe compare, 200 with sweep counts) for Vercel Cron or other external schedulers.
9. Unit tests for budget classification, renewal date rolling and notification message logic; integration tests for analytics, budgets, renewals/notifications, scheduler endpoint.
10. `[Code0 C2]` **API creation + database integration checkpoint:** developer asks Code0 to design/implement the analytics aggregation pipelines; independently verify against hand-computed fixtures (including ObjectId casting and empty data), integrate/fix, record activity.

**Technical considerations**
- Round only at output; budget status from unrounded spend with ratio rounded to 6 dp before classifying.
- Aggregations cast `userId` to `ObjectId`; empty results return zeros / empty arrays.
- Notification upsert `$set: { message }`, `$setOnInsert: { readAt: null }`; duplicate-key 11000 ignored.
- Update of a subscription removes its notifications before regenerating; delete/cancel removes them.
- Cron schedule from env, UTC timezone; sweep errors are caught and logged.
- Lazy refresh makes free-tier sleep harmless; throttle map must dedupe in-flight promises.

**Dependencies:** Phase 1 models/middleware; C1 complete.

**Deliverables:** Analytics, budget, renewal engine, notification services + routes; cron job; tests for all of the above.

**Testing / completion criteria**
- Summary values with mixed cycles match hand-computed fixtures; paused/cancelled excluded; empty account returns zeros.
- Budget thresholds verified at 79.9 / 80 / 100 / 100.01%; upsert/delete/cross-user isolation verified.
- Sweep tests: Jan 31 → Feb 28/29, multiple missed cycles, auto-cancel for non-auto-renew, alerts only inside `alertDays`, idempotent double-run, read state preserved, message wording correct.
- Notifications list/unreadCount/mark-read/read-all verified, cross-user 404.
- Code0 C2 completed, verified against hand calculations, recorded.

---

## Phase 3 — Frontend foundation: design system, auth and app shell

**Status:** Done (build + Vitest 19 passing; browser QA in Phase 6)

**Objective:** A Vite + React application implementing the Dock visual language, authentication flows and the protected app shell.

**Main tasks**
1. Scaffold `client/` (Vite + React 18, React Router, Axios, Recharts, `@fontsource-variable/inter`; scripts for dev/build/preview/test).
2. Implement `styles/tokens.css`, `base.css`, `components.css`, `layout.css` from `DESIGN.md` section 12.
3. Build shared primitives: `Icon`, `Modal`, `ConfirmDialog`, `StatusBadge`, `EmptyState`, `Spinner`, `Skeleton`, `PageHeader`, `Pagination`, toast region.
4. API layer: `api/client.js` (baseURL, token interceptor, 401 event), resource modules, `utils/errors.js`, `utils/format.js`, `utils/constants.js`.
5. `AuthContext` (bootstrap, login, register, logout, updateUser), `ToastContext`, route guards (`Protected`, `PublicOnly`).
6. `AuthLayout`, `LoginPage`, `RegisterPage` per design (split brand panel, gradient, responsive).
7. `AppLayout` with navbar, desktop nav pills, mobile menu, user menu, notification bell placeholder.
8. Client unit tests (Vitest) for `format.js` and error helpers.
9. Run dev server; verify register/login/bootstrap/logout in a browser.

**Technical considerations**
- No hard-coded hex values in components; use tokens. Chart colors via `var(--chart-N)`.
- Date-only formatting must not use `new Date('YYYY-MM-DD')`.
- Native `<dialog>` for modals; focus-visible ring; skip link; labels on every input.
- 401 interceptor must not loop on login/register failures.

**Dependencies:** Phases 1–2 API available; `DESIGN.md` tokens.

**Deliverables:** Vite client with design system, auth pages, app shell, API client, contexts, client unit tests; screenshots of auth pages.

**Testing / completion criteria**
- `npm run build` succeeds; lint-free console on pages; Vitest passes.
- Register → lands on `/dashboard`; refresh keeps session; logout returns to `/login`; anonymous visit to `/dashboard` redirects to `/login`; signed-in visit to `/login` redirects to `/dashboard`.
- Auth pages match `DESIGN.md` at desktop and mobile widths; keyboard-only navigation works.

---

## Phase 4 — Core product UI: dashboard, subscriptions, budgets, notifications, settings

**Status:** Done — implementation + 47 client tests + production build passing (2026-12-19); browser QA and Code0 C3 consolidated into Phase 6

**Objective:** Complete the primary user workflows in the browser against the real API.

**Main tasks**
1. `DashboardPage`: loading skeletons, error/retry, onboarding empty state, metric cards, category donut + legend, upcoming renewals list, budgets overview; parallel data loading.
2. `SpendByCategoryChart` and `BudgetProgress` components.
3. `SubscriptionsPage`: search (debounced), category/status filters, sort, pagination, responsive table, add/edit modal (`SubscriptionForm`), delete confirmation, empty/filtered-empty states, `?new=1` handling.
4. `BudgetsPage`: eight category cards, set/edit modal (category + limit), remove confirmation, live progress/status.
5. `NotificationBell` + `useNotifications` hook: polling every 60 s, dropdown, mark one/all read, unread badge, outside-click/Escape close, mobile positioning.
6. `SettingsPage`: name, currency, alert window; dirty-state save; updates AuthContext.
7. `NotFoundPage`.
8. `[Code0 C3]` **Component development checkpoint:** developer asks Code0 to build the spend-by-category chart and/or budget progress component from the real API shape and design tokens; independently verify empty/1/8 categories, long values, mobile width, accessibility and design fidelity, then integrate and record.
9. Browser verification of all workflows; fix issues found.

**Technical considerations**
- Notifications data refreshes when opening the bell and after mutations; `unreadCount` from API meta drives the badge.
- Subscription mutations show toasts and refresh list/dashboard; delete-last-row pagination edge case.
- Budgets page combines `GET /budgets` with `GET /analytics/by-category`.
- Forms map server `details[].field` to inline errors; pending buttons prevent double submits.
- Responsive table → cards with `data-label`; no horizontal overflow at 360 px.

**Dependencies:** Phases 2 and 3; C2 complete.

**Deliverables:** All core pages and components, working against the API; screenshots of dashboard, subscriptions, budgets, notifications, settings.

**Testing / completion criteria**
- Dashboard totals match API/hand calculation; chart updates after adding/editing subscriptions.
- Add/edit/delete subscription flows work with validation errors and confirmations; search/filter/sort/pagination work.
- Budget set/edit/remove shows correct status colors and labels.
- Bell shows unread count, marks one/all read, stays accurate after refresh.
- Settings save persists and changes currency formatting across pages.
- Code0 C3 completed, verified (edge cases + a11y + design), recorded.

---

## Phase 5 — CSV import / export (backend + UI)

**Status:** Done — implementation + 59 CSV tests (server total 258) + 61 client tests + production build passing (2026-12-19); browser QA and Code0 C4 consolidated into Phase 6

**Objective:** Spreadsheet-friendly migration and reporting with robust validation and a clear import report.

**Main tasks**
1. CSV row parsing/validation (header handling, case-insensitive enums, defaults, row numbers, limits, formula-injection escaping).
2. `POST /import/csv` (multer memory upload, MIME/extension checks, 1 MB / 500 rows, partial-success report, forced refresh) and `GET /export/csv` (canonical header, attachment, BOM).
3. Integration tests: valid import, partial failures with exact rows, unknown category, bad file type, empty file, missing headers, limits, header order/case, round trip, formula escaping.
4. `ImportExportPage`: file picker/dropzone, template download, import button states, import report, failed-rows table, export download via blob.
5. `public/duely-import-template.csv`.
6. `[Code0 C4]` **Debugging or testing checkpoint:** if a genuine bug surfaced in development, use Code0 to debug it (failing test first, fix verified); otherwise ask Code0 to generate Jest + Supertest tests for subscriptions/analytics and validate them with mutation checks. Record only what actually happened.

**Technical considerations**
- Validate all rows before inserting; `insertMany(..., { ordered: false })`.
- Row number = 1-based record index including header.
- Malformed CSV / missing headers / no rows / >500 rows → 400; >1 MB → 413.
- Export must re-import cleanly; leading formula characters escaped with `'`.

**Dependencies:** Phases 1–2 services; Phase 3 API client and layout; C3 complete.

**Deliverables:** CSV service + routes + tests; Import/Export page; template file.

**Testing / completion criteria**
- All CSV unit/integration tests pass, including round trip and exact failed-row reporting.
- UI upload with mixed valid/invalid rows shows the correct report; template downloads; export downloads and opens correctly in a spreadsheet; exported file re-imports.
- Code0 C4 completed with verified outcome, recorded.

---

## Phase 6 — QA, documentation and release readiness

**Status:** In progress — starting 2026-12-19

**Objective:** Prove the application works end to end, meet coverage and quality targets, finish documentation and prepare the repository for hand-off.

**Main tasks**
1. Run full backend test suite with coverage; close gaps to meet the ≥ 70% target on services/middleware/utils; fix failures/flakiness.
2. Run client unit tests and production build.
3. Start API + client against a real MongoDB connection (user-provided `MONGODB_URI`); run seed; execute the end-to-end browser verification of every core workflow (register, CRUD, dashboard math, budgets, renewals via seed/manual dates, notifications, CSV import/export, settings, cross-user access attempt, mobile width). Capture screenshots.
4. `[Code0 C5]` **Refactoring / final review checkpoint (buffer):** developer asks Code0 for a focused review (controller/service boundaries, renewal edge cases, or UI accessibility); verify and apply only justified changes; record.
5. Seed script final pass; README (setup, env, run, test, seed, demo credentials, architecture summary, screenshots, known limitations, Code0 summary, future work).
6. Finalize `CODE0_USAGE.md` (3–5 genuine entries), `plans/progress.md`, and verify `DUELY_MASTER_DOC.md` / `DESIGN.md` match the implementation.
7. Add and verify Vercel deployment artifacts: root `api/index.js` (cached `connectDb` + Express app), root `vercel.json` (client build, static output with SPA rewrites, `/api/*` → function, optional daily cron entry), production client build with `VITE_API_URL=/api/v1`; document env vars. Verify `server` tests still pass and the client builds for production.
8. Commit and push to `origin` (`https://github.com/AdityaWagh19/Duely.git`); verify a clean clone works per README instructions.
9. Optional, requires developer credentials: deploy on Vercel (Phase 7). Not assumed available.

**Technical considerations**
- E2E browser verification can use an installed browser (Playwright/Chromium/Edge) or manual walkthrough; screenshots stored under `docs/screenshots/`.
- No secrets committed; check `git status`/staged files for `.env`.
- Clean-clone check: fresh temp clone, `npm install` in server and client, tests, build.

**Dependencies:** Phases 1–5; user-provided MongoDB URI for live run; user participation in Code0 C5; deployment credentials only for the optional deployment step.

**Deliverables:** Passing test suite + coverage report, verified production build, seed script, README, screenshots, finalized `CODE0_USAGE.md` and `plans/progress.md`, pushed repository.

**Testing / completion criteria**
- `npm test` and `npm run test:coverage` pass in `server/`; coverage target met; `npm test` and `npm run build` pass in `client/`.
- Every item in the README manual verification checklist is observed against the running app with a real database.
- `CODE0_USAGE.md` has 3–5 genuine, verified activities; all docs synchronized; repository pushed; no secrets present.

---

## Phase 7 — Deployment on Vercel (optional, user-dependent)

**Status:** Blocked — requires developer accounts/credentials (Vercel + MongoDB Atlas)

**Objective:** Publish a live demo on Vercel backed by MongoDB Atlas.

**Chosen approach:** one Vercel project serving the React SPA and the Express API as a serverless function (root `api/index.js` + `vercel.json`). Two-project Vercel setups remain possible without code changes.

**Tasks (when the developer provides access/approval)**
- Create an Atlas cluster and database user; add `MONGODB_URI` (database `duely`) to Vercel project environment variables (`NODE_ENV=production`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_ORIGIN=https://<project>.vercel.app`, `CRON_ENABLED=false`, optional `CRON_SECRET`).
- Import the GitHub repository into Vercel (framework: Vite, root directory: repository root; build uses `client/` and installs `server/` dependencies; output `client/dist`). Set `VITE_API_URL=/api/v1` for the client build.
- Optional: add the Vercel Cron entry for `/api/v1/internal/cron/renewals` (daily) if the Vercel plan allows it and `CRON_SECRET` is configured.
- Verify the preview/production deployment: SPA routes fall back to `index.html`, `/api/v1/health` responds, register/login/CRUD/dashboard/CSV work end to end (same-origin → no CORS), refresh on nested routes works, DB connection reuse works across invocations.
- Run the seed script locally against Atlas to create the demo account if desired; update README with live URL and demo credentials.

**Technical considerations**
- Serverless has no long-lived timers: `CRON_ENABLED=false`; lazy refresh is the primary renewal trigger and works on any visit.
- Verify the function bundle includes server dependencies (`server/package.json` installed during build; add `functions.includeFiles` only if tracing misses files).
- Vercel's serverless rate-limit counters are per instance; acceptable for the MVP.
- Serverless DB connection reuse relies on the cached promise in `config/db.js`.

**Dependencies:** Phases 1–6 complete; Vercel account authorization; Atlas cluster + connection string; `CRON_SECRET` optional.

**Completion criteria:** Live URLs work end to end for every core workflow; README updated with links and demo credentials; no secrets in the repository. Not required for a complete local deliverable.
