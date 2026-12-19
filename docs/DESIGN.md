# Duely - Technical Design & UI Design System

> Technical design reference for Duely (architecture, database, API, data flows, security, error handling, technical decisions) **and** the source of truth for the app's visual language and UI behaviour.
> Product overview, setup, demo, testing summary and limitations live in [`../README.md`](../README.md).

---

## 1. Overview and design principles

Duely is a **modular monolith**: one React SPA talking to one Express API backed by one MongoDB database. The design optimizes for clarity, correctness and low operational cost over abstraction.

1. **Thin controllers, tested services.** Controllers parse HTTP input and shape responses, with no business logic or model access. Business logic (normalization, analytics, renewal sweeping, budget classification, CSV processing, receipt and statement discovery, Gmail scanning) lives in `services/` and pure helpers in `utils/`. Services may import Mongoose models directly for query construction; cross-service orchestration stays in services rather than controllers.
2. **Validate at the edge, enforce in the model.** Zod schemas validate every request; Mongoose adds schema-level validation and indexes as a second line of defense.
3. **Scope everything by user.** Every query includes `userId` from the verified JWT. There are no cross-user endpoints.
4. **UTC everywhere.** Date-only values are stored as UTC midnight and travel as `YYYY-MM-DD` strings. No local-time date parsing.
5. **Idempotent background logic.** The renewal engine can run any number of times, from cron or lazily from requests, with the same result.
6. **UI first.** The visual language is calm and confident (soft blue and cream canvas, cobalt actions, pill buttons, rounded white cards, pastel data cards) and is implemented with design tokens and shared CSS classes, with no UI framework.
7. **Read-only discovery.** Duely never asks for tool passwords or bank logins. It extracts subscription candidates from receipts, statements and an optional read-only Gmail connection, then lets the user review and approve every match.

---

## 2. Application architecture

### 2.1 System context

```
┌──────────────────────────┐   HTTPS / JSON (JWT Bearer)   ┌────────────────────────────────┐
│  React 18 SPA (Vite)     │ ─────────────────────────────▶ │  Express 4 API                 │
│  - pages & components    │ ◀───────────────────────────── │  routes → controllers →        │
│  - AuthContext           │        JSON envelopes           │  services → Mongoose models    │
│  - axios api modules     │   (CSV export/import blobs)     │  middleware: auth, validate,   │
│  - CSS design tokens     │                                 │  rate limit, error handler     │
└──────────────────────────┘                                 │  node-cron: renewal job        │
                                                             │  renewal engine (cron + lazy)  │
                                                             └───────────────┬────────────────┘
                                                                             │ Mongoose
                                                                             ▼
                                                                   ┌──────────────────┐
                                                                   │  MongoDB         │
                                                                   │  users           │
                                                                   │  subscriptions   │
                                                                   │  budgets         │
                                                                   │  notifications   │
                                                                   └──────────────────┘
```

- **Client:** React 18 + Vite, React Router, Axios, Recharts, plain CSS with custom properties. Deployed as static files (Vercel), including a public marketing homepage and the protected app shell.
- **Server:** Node.js 20+, Express 4, Mongoose 8, Zod, JWT, bcryptjs, helmet, cors, express-rate-limit, node-cron, multer, csv-parse, csv-stringify, mailparser. Runs as a long-lived Node process locally and can be deployed as a Vercel serverless function through `api/index.js` (section 3.6).
- **Discovery integrations:** receipt parser (`receipt.service.js`), bank statement recurrence detector (`statement.service.js`), service catalog (`serviceCatalog.js`) and optional read-only Gmail OAuth (`mailbox.service.js`, `mailProviders.js`). Refresh tokens are encrypted with AES-256-GCM (`utils/secretBox.js`).
- **Database:** MongoDB - Atlas in deployment, local MongoDB or `mongodb-memory-server` in development/tests.

### 2.2 Repository structure

```
Duely/
├── README.md                  # product overview, setup, demo, tests, limitations
├── vercel.json                # Vercel build, API rewrite, SPA fallback, daily cron
├── api/index.js               # Vercel serverless entry (cached DB connect + Express app)
├── docs/
│   ├── DESIGN.md              # this document
│   ├── CODE0_USAGE.md         # verified Code0 activity record
│   ├── demo/                  # demo video and subtitles
│   └── screenshots/           # README screenshots
├── server/
│   ├── package.json, jest.config.js, .env.example
│   └── src/
│       ├── app.js             # Express app (no listen, testable)
│       ├── server.js          # env check, DB connect, cron, listen, graceful shutdown
│       ├── config/            # env.js, db.js
│       ├── models/            # index.js, User.js, Subscription.js, Budget.js, Notification.js,
│       │                      # MailConnection.js
│       ├── schemas/           # Zod: common.js, auth.schema.js, subscription.schema.js,
│       │                      #      analytics.schema.js, budget.schema.js
│       ├── routes/            # index.js + auth, subscription, analytics, budget,
│       │                      #      notification, csv, connection, discover, internal routers
│       ├── controllers/       # HTTP only: auth, subscription, analytics, budget,
│       │                      #      notification, csv, connection, discover, cron
│       ├── services/          # auth, subscription, analytics, budget, renewal, notification,
│       │                      #      csv, receipt, statement, discovery, mailbox, mailProviders,
│       │                      #      serviceCatalog
│       ├── middleware/        # auth.js, cronAuth.js, validate.js, uploads.js, rateLimit.js,
│       │                      # errorHandler.js, notFound.js
│       ├── jobs/              # renewal.job.js (cron wiring)
│       ├── utils/             # AppError.js, asyncHandler.js, constants.js, dates.js,
│       │                      #      money.js, serialize.js, secretBox.js
│       ├── scripts/seed.js    # idempotent demo data script
│       └── tests/             # unit/, integration/, setup/ (memory server + DB helper)
└── client/
    ├── package.json, vite.config.js, index.html, .env.example
    ├── public/                # favicon, service logos, sample statement, import template
    └── src/
        ├── main.jsx, App.jsx
        ├── api/               # client.js + auth, subscriptions, analytics, budgets,
        │                      # notifications, csv, discover modules
        ├── context/           # AuthContext.jsx, ToastContext.jsx
        ├── layouts/           # AuthLayout.jsx, AppLayout.jsx
        ├── components/        # Brand, ServiceLogo, Icon, Modal, ConfirmDialog, StatusBadge,
        │                      # CategoryTag, EmptyState, ErrorPanel, Spinner, Skeleton, PageHeader,
        │                      # Pagination, MetricCard, BudgetProgress, BudgetForm, NotificationBell,
        │                      # SpendByCategoryChart, SubscriptionForm, SubscriptionTable,
        │                      # ToastRegion, RouteGuards, ConnectorModal, DiscoveryReview,
        │                      # CsvImportPanel, CsvExportPanel
        ├── pages/             # Home, Login, Register, Dashboard, Subscriptions, Budgets,
        │                      # Connections, Settings, NotFound
        ├── utils/             # constants.js, format.js, errors.js, subscription.js,
        │                      # profile.js, importExport.js, discovery.js, serviceLogos.js
        ├── tests/             # format, errors, subscription, profile, importExport, discovery
        └── styles/            # tokens.css, base.css, components.css, layout.css,
                               # connections.css, refresh.css, home.css
```

### 2.3 Request lifecycle

```
HTTP request
  → helmet, cors, express.json (100 kB), urlencoded (not used for CSV)
  → /api/v1 router
      → rateLimiter (auth routes only)
      → auth middleware (protected routes: verify JWT, load user, req.user)
      → upload middleware (multipart CSV route only)
      → validate(schemas) middleware (Zod: params / query / body)
      → controller → service → Mongoose → MongoDB
      → response envelope
  → notFound middleware (unmatched routes)
  → central errorHandler (all thrown/forwarded errors)
```

`asyncHandler` wraps every async controller so rejected promises reach `errorHandler`; no unhandled rejections from route handlers.

---

## 3. Backend design

### 3.1 Layers and responsibilities

| Layer | Responsibility | Must not contain |
|---|---|---|
| `routes/` | URL paths, HTTP methods, middleware ordering | Business logic, DB calls |
| `middleware/` | Cross-cutting concerns: auth, validation, upload parsing, rate limiting, errors | Resource-specific business rules |
| `controllers/` | Read validated request data, call one or more services, choose status code, build response envelope | Mongoose queries, calculations |
| `services/` | Business logic, orchestration, DB access, transactions/cascades, notification side effects | `req`/`res` objects |
| `schemas/` | Zod validation and normalization of inputs | DB access |
| `models/` | Mongoose schemas, indexes, helpers (e.g. password comparison) | Cross-collection orchestration |
| `utils/` | Pure helpers: dates, money, serializers, error class, async wrapper | I/O |

### 3.2 Module overview

| Module | Key functions |
|---|---|
| `utils/dates.js` | `parseDateOnly(str)`, `formatDateOnly(date)`, `startOfUTCDay(now)`, `addDaysUTC(date, days)`, `addMonthsUTC(date, months)`, `diffInDaysUTC(later, earlier)`, `todayStringUTC(now)` |
| `utils/money.js` | `round2(n)`, `roundTo(n, d)`, `toMonthly(cost, cycle)`, `CYCLE_MONTHS`, `classifyBudget(spend, limit)` → `{ status, ratio, percentUsed }` |
| `utils/constants.js` | Canonical `CATEGORIES`, `BILLING_CYCLES`, `SUBSCRIPTION_STATUSES`, `CURRENCIES`, `MAX_COST` |
| `utils/serialize.js` | `serializeUser`, `serializeSubscription`, `serializeNotification`, `serializeBudget` |
| `services/auth.service.js` | `register`, `login`, `getUser`, `updateProfile`, `signToken` |
| `services/subscription.service.js` | `list`, `getById`, `create`, `update`, `remove` |
| `services/analytics.service.js` | `getSummary`, `getCategorySpend` (raw), `getByCategory` (rounded), `getUpcoming` |
| `services/budget.service.js` | `listWithStatus`, `upsert`, `remove` |
| `services/renewal.service.js` | `sweepUser`, `sweepAll`, `ensureFreshForUser(userId, { force })` (throttle + in-flight de-duplication) |
| `services/notification.service.js` | `list`, `markRead`, `markAllRead`, `deleteForSubscription` |
| `services/csv.service.js` | `parseAndValidate`, `importCsv`, `exportCsv` |
| `jobs/renewal.job.js` | `startRenewalJob()` - schedules `renewal.service.sweepAll` with `node-cron` in UTC |
| `scripts/seed.js` | Rebuilds demo account data; prints demo credentials |

### 3.3 Configuration and startup

- `config/env.js` loads `dotenv` and exports typed values: `NODE_ENV`, `PORT` (5000), `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN` (7d), `CLIENT_ORIGIN` (comma-separated allowlist), `CRON_SCHEDULE` (`0 6 * * *`), `CRON_ENABLED` (`true`), `CRON_SECRET` (optional). Optional Gmail OAuth settings (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `TOKEN_ENCRYPTION_KEY`) are read at call time by the mailbox service so Gmail sync stays disabled until configured. Validation rejects partial Google configuration, invalid redirect URIs, and production Gmail setups without a dedicated `TOKEN_ENCRYPTION_KEY` of at least 16 characters.
  - In `test`: safe defaults (`JWT_SECRET=test-secret`) and no required DB URI (tests connect to the memory server).
  - In non-test: `MONGODB_URI` and `JWT_SECRET` are required; in production `JWT_SECRET` must be ≥ 16 chars and not the example value. `CRON_ENABLED` defaults to `false` when running on Vercel (`process.env.VERCEL`) unless explicitly set.
- `config/db.js`: `connectDb(uri)` wraps `mongoose.connect(uri)` and caches the connection promise on `globalThis.__duelyDbPromise` so serverless invocations reuse a warm connection; resolves immediately when `mongoose.connection.readyState === 1`; clears the cache on connection failure/close so the next call retries.
- `server.js`: validates env → connects Mongoose → starts HTTP server → starts cron (if enabled) → on `SIGINT`/`SIGTERM` stops cron, closes HTTP server and Mongoose connection; exits non-zero on startup failure.
- `app.js`: builds and exports the Express app without listening so Supertest can import it directly.
- `app.set('trust proxy', 1)` when `NODE_ENV=production` (correct client IPs for rate limiting behind Vercel/Render proxies).
- CORS: origin callback allows any origin in `CLIENT_ORIGIN` (comma-separated), plus requests without an `Origin` header (curl, same-origin, server-to-server). Methods `GET,POST,PUT,PATCH,DELETE,OPTIONS`; allowed headers `Content-Type, Authorization`; `Content-Disposition` exposed for CSV filename; credentials enabled so the browser carries the Gmail OAuth state cookie during the connect call.
- `helmet()` with defaults (API returns JSON, so default CSP is harmless).

### 3.4 Renewal engine (cron + lazy refresh)

The renewal engine is the most important reliability mechanism. It lives in `services/renewal.service.js` and is shared by the cron job and request-path refresh.

```
ensureFreshForUser(userId, { force = false } = {})
  key = userId + ':' + todayStringUTC()
  existing = inFlight.get(key)
  if existing:
    if !force → return existing (share the in-flight sweep)
    else → await existing (ignore failure), then run a fresh sweep below
  else if !force and throttle.has(key) → return
  p = sweepUser(userId).then(mark throttle done).finally(remove inFlight if current)
  inFlight.set(key, p); return p
  (the throttle set is cleared when it grows beyond 5,000 entries)
```

`ensureFreshForUser` runs at most one sweep per user per UTC day for non-forced callers, shares concurrent sweeps, and guarantees a fresh post-mutation sweep for forced callers (even if a sweep was already in flight).

`sweepUser(userId, now = new Date())`:

1. `today = startOfUTCDay(now)`. Load the user (for `alertDays`; if missing, stop).
2. **Normalize past dates:** find `{ userId, status: 'active', nextRenewalDate: { $lt: today } }` sorted by date.
   - `autoRenew = true`: compute `d = nextRenewalDate`; while `d < today`, `d = addMonthsUTC(d, CYCLE_MONTHS[billingCycle])` (guard: max 1,200 iterations). Save the new date.
   - `autoRenew = false`: set `status = 'cancelled'` and delete that subscription's notifications.
3. **Generate alerts:** reload active subscriptions with `nextRenewalDate` in `[today, today + user.alertDays]` inclusive. For each, build the message from `daysUntil` and `autoRenew`, then upsert:
   ```
   updateOne(
     { userId, subscriptionId, type: 'renewal', dueDate: nextRenewalDate },
     { $set: { message }, $setOnInsert: { readAt: null } },
     { upsert: true }
   )
   ```
   - Existing documents keep `readAt` but get refreshed wording; concurrent upserts hitting duplicate key `11000` are ignored.
4. Return counts `{ rolled, cancelled, notified }` (useful for logs/tests/seed).

- **Throttled callers (`ensureFreshForUser`)** - `GET /analytics/summary`, `/analytics/by-category`, `/analytics/upcoming`, `GET /budgets`, `GET /notifications`, and `PATCH /auth/me` (forced when `alertDays` changes).
- **Forced callers** - subscription create/update (after deleting that subscription's notifications) and CSV import.
- **Cron** - `jobs/renewal.job.js` schedules `sweepAll()` at `CRON_SCHEDULE` in UTC when `CRON_ENABLED=true` (long-lived processes only). `sweepAll()` takes distinct `userId` values from active subscriptions and runs `sweepUser` sequentially, logging a summary and catching errors so a failure never crashes the process.
- **Protected cron endpoint** - `GET|POST /internal/cron/renewals` exists for external schedulers such as Vercel Cron. If `CRON_SECRET` is not configured the route returns `404`; a missing/wrong `Authorization: Bearer <CRON_SECRET>` (or `x-cron-secret`) returns `401`; on success it runs `sweepAll()` and returns `{ rolled, cancelled, notified, users }`. The secret is compared with `crypto.timingSafeEqual`.
- **Why three triggers?** Hosts may sleep (free tiers) or be serverless (Vercel, where in-process timers do not survive between requests). The lazy refresh runs before any data the user sees, so the app is correct on the next visit even after days offline. Throttling keeps it to one sweep per user per UTC day; the engine is idempotent, so extra runs from cron or the protected endpoint are harmless.

### 3.6 Deployment design (Vercel + MongoDB Atlas)

**Preferred: one Vercel project (SPA + serverless API, same origin).**

- Root `vercel.json`:
  - `framework: null`, `installCommand` installs `client/` and `server/` dependencies, `buildCommand` runs `npm --prefix client run build`, and `outputDirectory: client/dist` serves the SPA as static output with SPA fallback (`/((?!api/).*)` → `/index.html`).
  - Routes `/api/*` to the serverless function `api/index.js` (`/api/(.*)` → `/api`; Express handles `/api/v1/...` unchanged because the function receives the original request URL).
  - `functions["api/index.js"].includeFiles: "server/src/**"` guarantees the server source is bundled with the function.
  - `crons` entry: `GET /api/v1/internal/cron/renewals` daily at `0 6 * * *` (UTC), authorized with `CRON_SECRET` (Vercel sends `Authorization: Bearer $CRON_SECRET` when the env var is configured). It is safe if the cron fires without `CRON_SECRET` set (endpoint returns 404) because lazy refresh remains the source of truth.
- Root `api/index.js`: calls `connectDb(process.env.MONGODB_URI)` (cached) then delegates to the Express app from `server/src/app.js`. Express's `app` is itself a `(req, res)` handler, so `module.exports = async (req, res) => { await connectDb(); return app(req, res); }`. A DB connection failure returns a JSON `500 INTERNAL_ERROR` envelope.
- Client build uses `VITE_API_URL=/api/v1` (relative, same origin → no CORS needed in this setup).
- Vercel environment variables: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_ORIGIN=https://<project>.vercel.app`, `CRON_ENABLED=false`, optional `CRON_SECRET`, and optional Gmail variables (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `TOKEN_ENCRYPTION_KEY`). `TOKEN_ENCRYPTION_KEY` is required when Gmail is enabled in production.
- Serverless consequences: no assumption of long-lived cron (lazy refresh is the source of truth), in-memory rate-limit counters and renewal throttles are per warm instance (harmless because the engine is idempotent), and DB connections are cached per warm instance.
- Function bundle: `api/index.js` requires `../server/src/app`, which pulls in server dependencies; Vercel traces the `require` graph plus the explicit `includeFiles` glob. `server/package.json` dependencies are installed by the custom `installCommand`. `server/src/tests/integration/vercelEntry.test.js` exercises the handler directly; a preview deployment remains the final check.

**Alternative: two projects** - client on Vercel (`VITE_API_URL=https://<api-domain>/api/v1`, CORS origin set to the Vercel domains) and the API either as a second Vercel project rooted at the repo (using the same `api/index.js` and Express app) or on a long-running host (Render/Railway) where `CRON_ENABLED=true` can be used. Nothing in the codebase depends on the single-project layout.

**Database:** MongoDB Atlas free cluster (`MONGODB_URI`), network access configured for Vercel's serverless egress (`0.0.0.0/0` is common for demos, with a dedicated least-privilege DB user and a strong password). Database name `duely`.

### 3.5 Seed script

`npm run seed` (in `server/`) connects with `MONGODB_URI`, upserts the demo user (`demo@duely.app` / `DemoPass123!`, overridable via `SEED_DEMO_EMAIL` / `SEED_DEMO_PASSWORD`), deletes and recreates that user's subscriptions, budgets and notifications with dates relative to today (some renewals in 1–7 days, some in 10–25 days, mixed cycles), then runs `sweepUser`. Budgets are set so the dashboard shows one `ok`, one `warning` and one `exceeded` budget. It is safe to re-run.

---

## 4. Frontend design

### 4.1 Stack and structure

- **React 18** with **Vite** (ESM), **React Router** (declarative routes), **Axios**, **Recharts**, **@fontsource-variable/plus-jakarta-sans** (self-hosted geometric sans with a friendly, premium feel).
- **Styling:** hand-written CSS, one approach only: `tokens.css` (custom properties) → `base.css` (reset, typography, utilities) → `components.css` (reusable classes) → `layout.css` (shell, auth, page grids) → `connections.css` (connectors, review queue, settings) → `refresh.css` (visual refresh overrides) → `home.css` (public homepage). Components use semantic classes and tokens; no Tailwind, no CSS-in-JS, no hard-coded palette values outside `tokens.css` (chart colors reference CSS variables).
- **Icons and logos:** small inline SVG icon set in `components/Icon.jsx` (monoline, `currentColor`, 1.75 stroke) and real brand logos in `public/logos/` rendered through `components/ServiceLogo.jsx` with a monogram fallback.

### 4.2 Routing and guards

| Route | Component | Guard |
|---|---|---|
| `/` | `HomePage` (public marketing page with product preview, connectors section, FAQ and demo CTA) | public, adapts nav for signed-in users |
| `/login`, `/register` | `LoginPage`, `RegisterPage` (`AuthLayout`) | `PublicOnly`: redirect signed-in users to `/dashboard` |
| `/dashboard`, `/subscriptions`, `/budgets`, `/connections`, `/settings` | pages inside `AppLayout` | `Protected`: while session bootstraps show a full-page loader; if anonymous redirect to `/login` (remembering `from`) |
| `/import-export` | redirect to `/connections?tab=csv` | inside `Protected` |
| `*` | `NotFoundPage` | public |

`Protected` renders an `<Outlet />` inside `AppLayout`; `PublicOnly` renders `<Outlet />` when anonymous. `/login?demo=1` and the "Try the live demo" button sign into the seeded demo workspace automatically.

### 4.3 State and data fetching

- **Server state is fetched per page.** No global cache library. Each page loads what it needs in `useEffect` with a cancellation flag (`let active = true; … return () => { active = false; }`) and explicit `loading | error | data` states. Dashboard and Budgets use `Promise.all` for parallel requests. Mutations re-fetch the affected data or update local state.
- **Global state is minimal:** `AuthContext` (session user, token, login/register/logout/updateUser, bootstrap) and `ToastContext` (toast queue). Everything else is local component state.
- **Session bootstrap:** on mount, if `localStorage['duely.token']` exists, call `authApi.me()`. Success → `user`; failure → clear token. `status` is `loading | authenticated | anonymous`.
- **401 handling:** the Axios response interceptor emits a `duely:unauthorized` window event for non-auth endpoints; `AuthContext` listens and logs out (clears token, navigates to `/login`). Login/register 401s are left to the form.
- **Toasts:** success/error notifications after mutations, announced via `aria-live="polite"`, auto-dismissed after 4.5 s, dismissible.

### 4.4 API client

- `api/client.js` creates an Axios instance with `baseURL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api/v1'`.
- Request interceptor adds `Authorization: Bearer <token>` when a token exists.
- Response interceptor: on `401` for a request that carried a token and is not `/auth/login` or `/auth/register`, dispatch `duely:unauthorized`.
- Resource modules (`auth.api.js`, `subscriptions.api.js`, `analytics.api.js`, `budgets.api.js`, `notifications.api.js`, `csv.api.js`, `discover.api.js`) return unwrapped data: `res.data.data` (and `meta` where needed). `discover.api.js` covers Gmail connection status/connect/scan/disconnect, receipt scanning (text or file) and statement scanning.
- `utils/errors.js` exposes `getApiError(error)` → `{ code, message, details }` with fallback `"Something went wrong. Please try again."`; `fieldErrors(details)` maps details to `{ [field]: message }` for forms.

### 4.5 Component inventory

| Component | Purpose |
|---|---|
| `Icon` | Named inline SVG icons (dashboard, subscriptions, wallet, upload, settings, bell, plus, search, edit, trash, close, logout, menu, check, alert, trend, calendar, download). |
| `Modal` | Accessible dialog built on native `<dialog>` (`showModal`), backdrop, Escape/close button, focus return, `aria-labelledby`. |
| `ConfirmDialog` | `Modal` variant for destructive confirmation with pending state. |
| `StatusBadge` | Pill badge for subscription status and budget status, with text (never color-only). |
| `EmptyState` | Icon, title, description, optional actions. |
| `Spinner` / `Skeleton` | Inline loading indicators and page skeletons. |
| `Pagination` | Previous/next + page summary (`Page X of Y`, total count), disabled at bounds. |
| `PageHeader` | Page title, subtitle, right-aligned actions. |
| `NotificationBell` | Bell button with unread badge, dropdown list, mark-one-read, mark-all-read; polls every 60 s and refreshes on open. |
| `SpendByCategoryChart` | Recharts donut with center total, accessible legend list (category, amount, share) and empty state. |
| `BudgetProgress` | Category label, spend/limit, percent, status badge, progress bar colored by status. |
| `SubscriptionForm` | Create/edit form with client validation, server field errors, pending state, and optional catalog preset prefill. |
| `SubscriptionTable` | Responsive table (cards on mobile via CSS + `data-label`) with right-aligned numeric columns and edit/delete actions. |
| `ServiceLogo` | Real brand logo from `public/logos` with a tinted monogram fallback. |
| `ConnectorModal` | "Add {service}" dialog with source options: Gmail receipt scan when connected, Connect or Reconnect Gmail when configured but not ready, sample receipt, manual entry. |
| `DiscoveryReview` | Shared review queue: editable fields, confidence, source badge, duplicate/currency hints, bulk add with per-row errors, inline validation notice, per-row retry and success state. |
| `CsvImportPanel` / `CsvExportPanel` | CSV import with partial report and export download in the Connectors page. |

### 4.6 Client utilities

- `utils/format.js`: `formatMoney(amount, currency)` via `Intl.NumberFormat` (max 2 fraction digits, `'N/A'` for invalid input); `formatDateOnly('YYYY-MM-DD')` via manual month names (never `new Date('YYYY-MM-DD')`); `formatDateTime(iso)`; `relativeDueLabel(daysUntil)`; `initials(name)`.
- `utils/constants.js`: category list (canonical order), statuses, cycles, currencies, `CATEGORY_COLOR_VAR` mapping, `CYCLE_LABELS`.
- `utils/discovery.js`: candidate-to-form/payload mapping, sample receipt builder, file validation for receipts and statements, duplicate-aware tracked service matching, labels.
- `utils/serviceLogos.js`: logo manifest and name/vendor alias resolution used by `ServiceLogo`.

**Homepage (`/`).** A public Dock-inspired marketing page with a hero and interactive product preview tabs (Dashboard, Connectors, Budgets), pastel "Why teams switch" cards, a connector orbit with real brand logos, auto-discovery cards, spend clarity visual, how-it-works steps, FAQ, closing CTA, footer and "Try the live demo" link to `/login?demo=1`.

**Connectors page (`/connections`).** Tabs: Find subscriptions (how-it-works steps, source cards for Gmail when configured, receipt scan and bank statement, plus the searchable popular-tools catalog with "Add" actions and tracked state), Receipts & email, Bank statement, and CSV & export. All scan actions feed the shared `DiscoveryReview` panel below the tabs.

---

## 5. Database design

### 5.1 Conventions

- Mongoose with `timestamps: true` on every schema. Collections: `users`, `subscriptions`, `budgets`, `notifications`.
- `_id` is the default ObjectId; API exposes `id` (string).
- Dates that represent a calendar day are stored as UTC midnight (`T00:00:00.000Z`). Converted at the schema/API boundary with `utils/dates.js`.
- Optional text fields default to `null`.
- Money fields are `Number` in major units; no aggregation stores money.
- All user-owned collections index `userId` and are queried with it.

### 5.2 Collections

**User (`users`)**

| Field | Type | Constraints |
|---|---|---|
| name | String | required, trim, minlength 2, maxlength 60 |
| email | String | required, unique, lowercase, trim, match email regex, maxlength 254 |
| passwordHash | String | required, `select: false` |
| currency | String | enum `['INR','USD','EUR']`, default `'INR'` |
| alertDays | Number | min 1, max 60, integer validator, default 7 |

Methods: `comparePassword(candidate)` using `bcrypt.compare`; pre-save hook hashing with `bcryptjs` (cost 10) only when `passwordHash` is modified (accepts plain `password` via service). Prefer explicit hashing in `auth.service.js` and storing `passwordHash` directly - no virtual password complexity in the model.

**Subscription (`subscriptions`)**

| Field | Type | Constraints |
|---|---|---|
| userId | ObjectId | ref `User`, required, index |
| name | String | required, trim, minlength 1, maxlength 80 |
| vendor | String | trim, maxlength 80, default null |
| category | String | enum (8 values), required |
| cost | Number | required, min 0, max 1e9, finite |
| billingCycle | String | enum `['monthly','quarterly','yearly']`, required |
| nextRenewalDate | Date | required (UTC midnight) |
| seats | Number | min 1, max 10000, integer, default 1 |
| status | String | enum `['active','paused','cancelled']`, default `'active'` |
| autoRenew | Boolean | default true |
| owner | String | trim, maxlength 80, default null |
| notes | String | trim, maxlength 500, default null |

Indexes: `{ userId: 1, status: 1, nextRenewalDate: 1 }`, `{ userId: 1, category: 1 }`.
Virtual/helper: `monthlyCost = toMonthly(cost, billingCycle)` (computed, not stored).

**Budget (`budgets`)**

| Field | Type | Constraints |
|---|---|---|
| userId | ObjectId | ref `User`, required |
| category | String | enum (same 8), required |
| monthlyLimit | Number | required, min > 0 (validator), max 1e9, finite |

Index: unique `{ userId: 1, category: 1 }`.

**Notification (`notifications`)**

| Field | Type | Constraints |
|---|---|---|
| userId | ObjectId | ref `User`, required |
| subscriptionId | ObjectId | ref `Subscription`, required |
| type | String | enum `['renewal']`, default `'renewal'` |
| message | String | required, trim |
| dueDate | Date | required (UTC midnight) |
| readAt | Date | default null |

Indexes: unique `{ userId: 1, subscriptionId: 1, type: 1, dueDate: 1 }`; `{ userId: 1, readAt: 1, createdAt: -1 }`.
Note: Mongoose `unique` is an index, not a validator; services catch duplicate-key error `11000`.

**MailConnection (`mailconnections`)**

| Field | Type | Constraints |
| --- | --- | --- |
| userId | ObjectId | ref `User`, required, index |
| provider | String | enum `['gmail']` (Outlook and others are future additions) |
| email | String | required, lowercase, trim, maxlength 254 |
| refreshToken | String | required, `select: false`; AES-256-GCM encrypted (`v1:iv:tag:ciphertext`) |
| scope | String | granted OAuth scopes, maxlength 500 |
| lastSyncedAt | Date | last successful scan |
| needsReconnect | Boolean | set when Google reports an expired or revoked grant |

Index: unique `{ userId: 1, provider: 1 }`. Tokens are decrypted only for a scan or revoke; API responses never include them.

### 5.3 Serialization contracts

- **User:** `{ id, name, email, currency, alertDays, createdAt, updatedAt }`.
- **Subscription:** `{ id, name, vendor, category, cost, billingCycle, monthlyCost, nextRenewalDate, seats, status, autoRenew, owner, notes, createdAt, updatedAt }` where `monthlyCost = round2(toMonthly(cost, billingCycle))` and `nextRenewalDate = formatDateOnly(...)`.
- **Budget (with status):** `{ category, monthlyLimit, monthlySpend, percentUsed, status }` (currency is the user's display currency; no symbol fields).
- **Notification:** `{ id, subscriptionId, type, message, dueDate, readAt, createdAt }` with `dueDate` as `YYYY-MM-DD`.
- Serializers always map `_id → id` and never leak `userId`, `__v` or `passwordHash`.

### 5.4 Data integrity and lifecycle

- Subscription create/update/delete check ownership through `{ _id: id, userId }` filters; the result is `404` whether the document does not exist or belongs to someone else.
- Deleting a subscription deletes its notifications in the same service call.
- Updating a subscription deletes its notifications, then a forced refresh regenerates alerts if still in the alert window.
- Index creation is handled by Mongoose `autoIndex` (fine at this scale). Integration tests wait for model init before relying on unique indexes.
- Budget upsert uses `findOneAndUpdate(..., { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true })`; a rare concurrent duplicate-key error is mapped to a retry/conflict by `errorHandler`.

---

## 6. API design

### 6.1 Conventions

- Base URL: `/api/v1`. Content type: `application/json` (except CSV export and multipart import).
- Protected requests send `Authorization: Bearer <token>`.
- **Success envelope:** `{ "success": true, "data": ..., "meta"?: {...} }`.
- **Error envelope:** `{ "success": false, "error": { "code": "...", "message": "...", "details"?: [{ "field": "...", "message": "..." }] } }`.
- **Date-only fields** (`nextRenewalDate`, `dueDate`): request and response use `YYYY-MM-DD`. Full timestamps use ISO-8601 UTC.
- **IDs:** 24-hex ObjectId strings. Malformed ids return `400 VALIDATION_ERROR` with `details: [{ field: "id", message: "Invalid id" }]`.
- **Validation:** body schemas use `.strict()` so unknown fields are rejected (`400 VALIDATION_ERROR`). Query schemas are strict as well (unknown parameters are rejected to surface client typos), while empty-string optional filters are normalized to `undefined` before validation.

**Error codes**

| Code | HTTP | When |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Zod failures, invalid id/category, malformed CSV, missing/invalid file |
| `UNAUTHORIZED` | 401 | Missing, malformed or invalid token; account no longer exists |
| `TOKEN_EXPIRED` | 401 | Expired JWT |
| `INVALID_CREDENTIALS` | 401 | Login with wrong email or password |
| `NOT_FOUND` | 404 | Unknown route or resource (including another user's resource) |
| `CONFLICT` | 409 | Duplicate email (and unexpected duplicate keys) |
| `MAILBOX_NOT_CONNECTED` | 409 | Gmail scan requested without a connected mailbox |
| `MAILBOX_RECONNECT_REQUIRED` | 409 | Refresh token expired or was revoked; user must reconnect Gmail |
| `PAYLOAD_TOO_LARGE` | 413 | JSON body > 100 kB, CSV or receipt upload > 1 MB |
| `RATE_LIMITED` | 429 | Auth rate limit exceeded (20 requests / 15 min / IP) or authenticated API limit exceeded (300 requests / 15 min per user) |
| `INTERNAL_ERROR` | 500 | Unexpected failure; generic message, details logged server-side only |
| `UPSTREAM_ERROR` | 502 | Gmail API or OAuth token endpoint failed or returned an unexpected response |
| `MAILBOX_NOT_CONFIGURED` | 503 | Gmail OAuth credentials are not present on the server |

### 6.2 Endpoint reference

| Method | Path | Auth | Purpose | Success | Errors |
|---|---|---|---|---|---|
| GET | `/health` | no | Liveness check | 200 | - |
| POST | `/auth/register` | no | Create account and session | 201 | 400, 409, 429 |
| POST | `/auth/login` | no | Sign in | 200 | 400, 401, 429 |
| GET | `/auth/me` | yes | Current user | 200 | 401 |
| PATCH | `/auth/me` | yes | Update name / currency / alertDays | 200 | 400, 401 |
| GET | `/subscriptions` | yes | List with `page, limit, q, category, status, sort` | 200 | 400, 401 |
| POST | `/subscriptions` | yes | Create | 201 | 400, 401 |
| GET | `/subscriptions/:id` | yes | Get one | 200 | 400, 401, 404 |
| PATCH | `/subscriptions/:id` | yes | Partial update | 200 | 400, 401, 404 |
| DELETE | `/subscriptions/:id` | yes | Delete (+ its notifications) | 204 | 400, 401, 404 |
| GET | `/analytics/summary` | yes | Monthly total, yearly projection, active count | 200 | 401 |
| GET | `/analytics/by-category` | yes | Monthly spend per category | 200 | 401 |
| GET | `/analytics/upcoming?days=30` | yes | Upcoming renewals (`days` 1–90) | 200 | 400, 401 |
| GET | `/budgets` | yes | Budgets with live status | 200 | 401 |
| PUT | `/budgets/:category` | yes | Upsert budget `{ monthlyLimit }` | 200 | 400, 401 |
| DELETE | `/budgets/:category` | yes | Remove budget | 204 | 400, 401, 404 |
| GET | `/notifications` | yes | Latest 50, unread first; `meta.unreadCount` | 200 | 401 |
| PATCH | `/notifications/:id/read` | yes | Mark one read | 200 | 400, 401, 404 |
| POST | `/notifications/read-all` | yes | Mark all read | 200 | 401 |
| POST | `/import/csv` | yes | Upload CSV (`multipart`, field `file`) | 200 | 400, 401, 413 |
| GET | `/export/csv` | yes | Download CSV (attachment) | 200 | 401 |
| GET | `/connections` | yes | Gmail availability and connection status | 200 | 401 |
| GET | `/connections/catalog` | yes | Recognised services (`key, name, vendor, category`) | 200 | 401 |
| GET | `/connections/gmail/connect` | yes | Signed Google OAuth URL (503 when unconfigured) | 200 | 400, 401, 503 |
| GET | `/connections/gmail/callback` | signed state + browser cookie | Exchange code, encrypt refresh token, redirect to `/connections?tab=connect&mailbox=gmail&status=...` | 302 | public route |
| POST | `/connections/gmail/scan` | yes | Search Gmail (optionally `{ serviceKey }`) and return review candidates | 200 | 400, 401, 409, 502, 503 |
| DELETE | `/connections/gmail` | yes | Best-effort revoke and delete stored connection | 200 | 400, 401 |
| POST | `/discover/receipts` | yes | Extract a candidate from pasted text or an `.eml`/`.txt` upload | 200 | 400, 401, 413 |
| POST | `/discover/statement` | yes | Detect recurring charges in a statement CSV (`dateFormat`: auto, dmy, mdy) | 200 | 400, 401, 413 |
| GET, POST | `/internal/cron/renewals` | cron secret | Run the renewal sweep for external schedulers (Vercel Cron). Disabled (404) unless `CRON_SECRET` is set | 200 | 401, 404 |

Notes:
- `/analytics/summary|by-category|upcoming`, `/budgets` (GET) and `/notifications` (GET) call `ensureFreshForUser(req.user.id)` before computing.
- `PATCH /auth/me` forces a refresh when `alertDays` changes.
- Auth rate limiter applies to `/auth/register` and `/auth/login` only (20 requests / 15 min / IP); authenticated routers apply `userApiLimiter` (300 requests / 15 min keyed by `req.user._id`) after `auth`.

### 6.3 Payloads and response shapes

**Register** - `POST /auth/register`

```json
{ "name": "Priya Sharma", "email": "priya@example.com", "password": "correct-horse-9" }
```

`201`:

```json
{
  "success": true,
  "data": {
    "token": "<jwt>",
    "user": { "id": "665f...", "name": "Priya Sharma", "email": "priya@example.com", "currency": "INR", "alertDays": 7, "createdAt": "2026-12-19T10:00:00.000Z", "updatedAt": "2026-12-19T10:00:00.000Z" }
  }
}
```

**Login** - `POST /auth/login` with `{ "email", "password" }` → `200` with the same `{ token, user }` data.

**Profile** - `GET /auth/me` → `200` `{ user }`. `PATCH /auth/me` body: any subset of `{ "name": "…", "currency": "USD", "alertDays": 14 }` (at least one) → `200` `{ user }`.

**Create subscription** - `POST /subscriptions`

```json
{
  "name": "GitHub Team",
  "vendor": "GitHub",
  "category": "Dev Tools",
  "cost": 4200,
  "billingCycle": "monthly",
  "nextRenewalDate": "2027-01-15",
  "seats": 5,
  "owner": "Priya",
  "autoRenew": true,
  "status": "active",
  "notes": null
}
```

`201`:

```json
{
  "success": true,
  "data": {
    "id": "665f1c2a9b1e4a0012ab34cd",
    "name": "GitHub Team",
    "vendor": "GitHub",
    "category": "Dev Tools",
    "cost": 4200,
    "billingCycle": "monthly",
    "monthlyCost": 4200,
    "nextRenewalDate": "2027-01-15",
    "seats": 5,
    "status": "active",
    "autoRenew": true,
    "owner": "Priya",
    "notes": null,
    "createdAt": "2026-12-19T10:05:00.000Z",
    "updatedAt": "2026-12-19T10:05:00.000Z"
  }
}
```

**Update subscription** - `PATCH /subscriptions/:id` with any subset of editable fields (e.g. `{ "status": "paused" }` or `{ "cost": 5000, "notes": null }`). At least one field is required. Returns the updated subscription.

**List subscriptions** - `GET /subscriptions?page=1&limit=10&q=git&category=Dev%20Tools&status=active&sort=-cost`

```json
{
  "success": true,
  "data": [ /* subscription objects */ ],
  "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 }
}
```

Defaults: `page=1` (max 1000), `limit=10` (max 100), `sort=nextRenewalDate` (ascending). `totalPages = Math.ceil(total / limit)`. The page cap bounds `skip` to at most ~100k documents (10M skipped rows would be a cheap DoS).

**Analytics summary** - `GET /analytics/summary`

```json
{ "success": true, "data": { "monthlyTotal": 12450.5, "yearlyProjection": 149406, "activeCount": 9 } }
```

**Analytics by category** - `GET /analytics/by-category`

```json
{
  "success": true,
  "data": [
    { "category": "Dev Tools", "monthlySpend": 5400, "count": 3 },
    { "category": "Design", "monthlySpend": 2100.33, "count": 2 }
  ]
}
```

**Upcoming renewals** - `GET /analytics/upcoming?days=30` → subscription objects plus `"daysUntil": 3`, sorted by date ascending.

**Budgets** - `GET /budgets` (ordered by the canonical category order):

```json
{
  "success": true,
  "data": [
    { "category": "Dev Tools", "monthlyLimit": 6000, "monthlySpend": 5400, "percentUsed": 90, "status": "warning" },
    { "category": "Design", "monthlyLimit": 1500, "monthlySpend": 2100.33, "percentUsed": 140.02, "status": "exceeded" }
  ]
}
```

`PUT /budgets/:category` body `{ "monthlyLimit": 6000 }` → `200` with the budget object including live status. `DELETE /budgets/:category` → `204`.

**Notifications** - `GET /notifications`

```json
{
  "success": true,
  "data": [
    { "id": "665f...", "subscriptionId": "665e...", "type": "renewal", "message": "Figma renews in 3 days", "dueDate": "2026-12-22", "readAt": null, "createdAt": "2026-12-19T06:00:00.000Z" }
  ],
  "meta": { "unreadCount": 2 }
}
```

`PATCH /notifications/:id/read` → `200` with the updated notification (`readAt` ISO string). `POST /notifications/read-all` → `200` `{ "updated": 2 }`.

**CSV import** - `POST /import/csv` (`multipart/form-data`, field `file`)

```json
{
  "success": true,
  "data": {
    "totalRows": 30,
    "imported": 27,
    "failed": [
      { "row": 4, "errors": ["cost: must be a number greater than or equal to 0"] },
      { "row": 11, "errors": ["billingCycle: must be one of monthly, quarterly, yearly"] }
    ]
  }
}
```

**CSV export** - `GET /export/csv` → `200`, `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="duely-subscriptions-2026-12-19.csv"`, UTF-8 BOM, canonical header, all subscriptions ordered by `createdAt` ascending.

### 6.4 CSV format

Canonical header:

```
name,vendor,category,cost,billingCycle,nextRenewalDate,seats,autoRenew,status,owner,notes
```

| Column | Required | Parsing rules |
|---|---|---|
| name | yes | trimmed, 1–80 chars |
| vendor | no | trimmed, ≤ 80, empty → null |
| category | yes | case-insensitive match to the 8 categories, stored canonical; unknown → row error listing valid values |
| cost | yes | decimal number ≥ 0 and ≤ 1e9 (no currency symbols, no thousands separators) |
| billingCycle | yes | case-insensitive `monthly` / `quarterly` / `yearly` |
| nextRenewalDate | yes | strict `YYYY-MM-DD`, real calendar date |
| seats | no | integer 1–10000; empty → 1 |
| autoRenew | no | case-insensitive `true`/`false` (also `yes`/`no`, `1`/`0`); empty → true |
| status | no | case-insensitive `active`/`paused`/`cancelled`; empty → active |
| owner | no | trimmed, ≤ 80, empty → null |
| notes | no | trimmed, ≤ 500, empty → null |

Parsing details: UTF-8 (`bom: true`), header names trimmed and lowercased, unknown columns ignored, duplicate headers rejected, `skip_empty_lines: true`, columns parsed as arrays with `relax_column_count: true` so a row with the wrong column count becomes a row error ("expected N columns, found M") instead of failing the whole file. Row numbers are 1-based record numbers including the header (header = row 1). Limits: file ≤ 1 MB, ≤ 500 data rows. Whole-file validation happens before any insert; valid rows are inserted with `insertMany(..., { ordered: false })` after all rows are validated. Then `ensureFreshForUser(userId, { force: true })`.

Export cell escaping: quote per RFC 4180 via `csv-stringify`; text cells whose first character is `=`, `+`, `-`, `@`, `\t` or `\r` are prefixed with `'`.

### 6.5 Discovery and Gmail OAuth

Discovery sources produce the same candidate shape for the review UI:

```json
{
  "name": "ChatGPT Plus",
  "vendor": "OpenAI",
  "category": "Other",
  "cost": 20,
  "billingCycle": "monthly",
  "nextRenewalDate": "2027-01-12",
  "seats": 1,
  "autoRenew": true,
  "status": "active",
  "source": "gmail",
  "serviceKey": "openai",
  "confidence": "high",
  "detectedCurrency": "USD",
  "evidence": "Email: Your ChatGPT Plus receipt",
  "duplicateOf": null
}
```

- **Receipt parser (`receipt.service.js` + `serviceCatalog.js`).** Matches 91 known services by sender domain, aliases and plan words; falls back to sender/subject inference for unknown merchants when subscription signals exist. Extracts labeled totals, billing cycles and explicit renewal dates (derived from the receipt date otherwise), ignoring one-off mail. Accepts pasted text and `.eml`/`.txt` uploads (mailparser, 1 MB limit).
- **Statement detector (`statement.service.js`).** Auto-detects delimiter and header row, finds date/description/amount or debit/credit columns, normalizes bank narrations, requires recurring clusters with steady amounts (5% for two charges, 8% for three or more) and monthly, quarterly or yearly intervals, and rolls the next renewal forward. Parsed in memory only.
- **Gmail connector (`mailbox.service.js` + `mailProviders.js`).**
  1. `GET /connections/gmail/connect` signs a 10-minute HS256 state token `{ sub, purpose: 'mailbox_oauth', provider: 'gmail' }`, sets an HttpOnly, SameSite=Lax state cookie scoped to `/api/v1/connections` (cleared after callback), and returns a Google authorization URL requesting `openid email https://www.googleapis.com/auth/gmail.readonly` with `access_type=offline` and `prompt=consent`.
  2. Google redirects to `GET /connections/gmail/callback?code&state`. The callback requires the state query value to match the browser state cookie in constant time before doing any token exchange, then verifies the signed state, exchanges the code at `oauth2.googleapis.com/token`, reads the mailbox address from the Gmail profile endpoint, encrypts the refresh token with AES-256-GCM and upserts `MailConnection`. The browser is redirected back to the app with `status=connected` or `status=error`.
  3. `POST /connections/gmail/scan` refreshes the access token, lists messages matching a billing query over the last 18 months (or a service-targeted query for `serviceKey`), fetches message bodies in memory, decodes base64url parts and feeds them through the receipt parser. Raw bodies are never persisted. `invalid_grant` or another `ProviderAuthError` marks `needsReconnect` and returns `409 MAILBOX_RECONNECT_REQUIRED`; transient network, 5xx or 429 errors return an upstream error without forcing re-consent.
  4. `DELETE /connections/gmail` best-effort revokes the token at Google and deletes the record.
- **Duplicates.** Before returning candidates, the service compares candidate names with the user's existing subscriptions using loose, bidirectional prefix matching with a four-character minimum prefix guard, and sets `duplicateOf`; the review UI leaves duplicates unselected by default. The loose match is intentionally conservative because flagged rows remain editable and selectable.
- **Gmail-only rollout.** Only Gmail is exposed in the UI today. The provider table is structured so Outlook and other mailbox connectors can be added later.
- **Developer info stays out of the UI.** When Gmail credentials are absent, the Gmail source card is hidden and the app shows no environment variable names or setup instructions to end users.

---

## 7. Core interactions and data flows

### 7.1 Sign in and session bootstrap

```
Browser                          API                              MongoDB
  │ POST /auth/login {email,pw}    │                                  │
  │ ──────────────────────────────▶│ find user by email (select +pw)  │
  │                                │ ────────────────────────────────▶│
  │                                │ bcrypt.compare(pw, hash)         │
  │                                │ sign JWT { sub: user._id }       │
  │ ◀──────────────────────────────│ 200 { token, user }              │
  │ store token; set user          │                                  │
  │ navigate → /dashboard          │                                  │
  │ GET /analytics/summary (+ 3)   │ auth → user → refresh → compute  │
```

- On reload: token in `localStorage` → `GET /auth/me` → authenticated, or clear → `/login`.
- On logout: clear token and user; navigate to `/login`.
- On any protected `401`: interceptor dispatches `duely:unauthorized` → same cleanup.

### 7.2 Subscription create / update / delete

```
POST /subscriptions
  validate body → subscription.service.create(userId, data)
    → insert subscription → renewal.ensureFreshForUser(userId, { force: true })
    → return serialized subscription (201)

PATCH /subscriptions/:id
  validate id + partial body → findOneAndUpdate({ _id, userId }, ...)
    → if not found: 404
    → notification.deleteForSubscription(userId, id)
    → renewal.ensureFreshForUser(userId, { force: true })
    → return serialized subscription (200)

DELETE /subscriptions/:id
  findOneAndDelete({ _id, userId }) → if not found: 404
    → notification.deleteForSubscription(userId, id) → 204
```

### 7.3 Dashboard load

```
DashboardPage mounts
  Promise.all([
    GET /analytics/summary,
    GET /analytics/by-category,
    GET /analytics/upcoming?days=30,
    GET /budgets
  ])
  Each request runs ensureFreshForUser (first one sweeps; others reuse the in-flight promise or the daily throttle).
  Render: metric cards ← summary (+ upcoming.length)
          donut + legend ← byCategory
          renewal list ← upcoming
          budget overview ← budgets (top 4 by percentUsed, or all with progress)
```

### 7.4 Renewal sweep (cron or lazy)

```
for user in scope:
  today = startOfUTCDay()
  past = active subscriptions with nextRenewalDate < today
  for sub in past:
    if autoRenew: sub.nextRenewalDate = addMonthsUTC(...) until >= today; save
    else: sub.status = 'cancelled'; save; delete notifications of sub
  windowEnd = addDaysUTC(today, user.alertDays)
  for sub in active subscriptions with today <= nextRenewalDate <= windowEnd:
    days = diffInDaysUTC(nextRenewalDate, today)
    message = "<name> renews|expires today|tomorrow|in N days"
    upsert notification on (userId, subscriptionId, 'renewal', nextRenewalDate)
```

### 7.5 Budget status

```
analytics.getCategorySpend(userId) → raw monthly spend per category (aggregation, active only)
for each budget:
  spend   = rawSpend[category] ?? 0
  ratio   = round(spend / monthlyLimit, 6)
  status  = ratio > 1 ? 'exceeded' : ratio >= 0.8 ? 'warning' : 'ok'
  output  = { category, monthlyLimit, monthlySpend: round2(spend), percentUsed: round2(ratio * 100), status }
```

### 7.6 CSV import

```
Browser                         API                                MongoDB
  │ multipart file (≤1MB)         │                                    │
  │ ─────────────────────────────▶│ multer memory (size limit)         │
  │                                │ validate file type/extension       │
  │                                │ parse CSV → header checks → rows   │
  │                                │ validate every row (Zod schema)    │
  │                                │ insert valid rows (ordered:false)  │
  │                                │ force refresh (roll + alerts)      │
  │ ◀──────────────────────────────│ 200 { totalRows, imported, failed }│
  │ show report (row + errors)     │                                    │
```

### 7.7 CSV export

```
GET /export/csv → auth → load user subscriptions (createdAt asc)
  → map to canonical rows (sanitize formula-leading text cells)
  → csv-stringify with header → prepend UTF-8 BOM → send text/csv attachment
Client: axios GET with responseType 'blob' → object URL → temporary <a download> click → revoke
```

---

## 8. Authentication, authorization and security

- **Passwords:** bcryptjs cost 10; hashing in `auth.service.register`; login compares with `bcrypt.compare`. Password length 8–72 (bcrypt's 72-byte input limit). Login uses a constant dummy hash comparison when the email is unknown to equalize timing.
- **JWT:** HS256 only (`jwt.sign(..., { algorithm: 'HS256' })` and `jwt.verify(..., { algorithms: ['HS256'] })`), payload `{ sub: <userId> }`, `expiresIn = JWT_EXPIRES_IN` (default `7d`). Signed and verified with `JWT_SECRET` from env. `auth` middleware:
  1. Read `Authorization: Bearer <token>`; missing/malformed → `401 UNAUTHORIZED`.
  2. `jwt.verify` with the algorithm allowlist; `TokenExpiredError` → `401 TOKEN_EXPIRED`; other JWT errors (including wrong algorithm) → `401 UNAUTHORIZED`.
  3. Load user by `sub` (without hash); missing → `401 UNAUTHORIZED`.
  4. Attach `req.user` and continue.
- **Authorization:** every subscription, budget and notification query is filtered by `req.user._id`. There are no admin or shared resources. Resource existence is never leaked across users (`404`).
- **Rate limiting:** `express-rate-limit` with standard headers and JSON `RATE_LIMITED` (429) via handler. `authLimiter`: `POST /auth/login` and `POST /auth/register`, 20 requests / 15 minutes / IP. `userApiLimiter`: authenticated routers after `auth`, 300 requests / 15 minutes keyed by `req.user._id` (shared IPs do not interfere, and a single user cannot exhaust an IP bucket). Both are skipped when `NODE_ENV=test`; the shared `createLimiter` factory is exercised with small limits in unit tests.
- **Transport & headers:** `helmet()` defaults; CORS allowlist from `CLIENT_ORIGIN`; JSON body limit 100 kB; CSV upload limit 1 MB (memory storage, single file, field `file`).
- **Input hardening:** Zod strict body schemas; regex special characters escaped in `q` (plus 80-char limit); Mongoose casting and schema validation; ObjectId format validated before querying.
- **CSV hardening:** MIME allowlist (`text/csv`, `application/csv`, `application/vnd.ms-excel`, `text/plain`) plus `.csv` filename check; size and row limits; formula-injection escaping on export.
- **Gmail OAuth hardening:** read-only scope only (`gmail.readonly`); signed short-lived state token bound to the initiating browser with an HttpOnly, SameSite=Lax cookie matched in constant time before token exchange and cleared at callback; refresh tokens encrypted at rest with AES-256-GCM (`TOKEN_ENCRYPTION_KEY`, required in production when Gmail is enabled, or a key derived from `JWT_SECRET` in development and test); tokens excluded from queries by default (`select: false`) and never returned in responses; scan results are parsed in memory and email bodies are not stored; disconnect revokes and deletes the token.
- **Discovery input hardening:** receipt uploads accept `.eml`/`.txt` only with a 1 MB limit; statement uploads accept `.csv` with a 1 MB limit and 5,000-row cap; pasted receipt text is capped at 20,000 characters; all candidate values are validated against subscription rules during review and again by the subscription API.
- **Scheduler endpoint:** `/internal/cron/renewals` returns `404` when `CRON_SECRET` is unset; otherwise requires `Authorization: Bearer <CRON_SECRET>` (or `x-cron-secret`), compared with `crypto.timingSafeEqual`; wrong/missing secret → `401 UNAUTHORIZED`. It runs only the idempotent sweep and exposes no user data.
- **Secrets:** only in `server/.env` (git-ignored) and the hosting provider's environment settings; `.env.example` holds placeholders. The client only knows the API URL. Developer configuration details are never rendered in the user interface.
- **Error hygiene:** production 500s return `"Something went wrong"` with no stack or driver details; logs stay server-side.
- **Known trade-off:** JWT in `localStorage` is readable by injected scripts; acceptable for the MVP and documented. Future: httpOnly cookies with CSRF protection.

---

## 9. Error handling and validation

- **`AppError(statusCode, code, message, details)`** in `utils/AppError.js`, with `statusCode`, `code`, `message`, `details`, `isOperational = true`. Services throw it for expected failures (validation, not found, conflict, invalid credentials).
- **`asyncHandler(fn)`** wraps async controllers and forwards rejections to `next`.
- **`validate(schemas)`** (`schemas: { params?, query?, body? }`): runs Zod `safeParse` on each provided part, replaces `req.params` / `req.query` / `req.body` with the parsed data, and throws `AppError(400, 'VALIDATION_ERROR', 'Invalid input', details)` on failure, where each issue becomes `{ field: issue.path.join('.') || 'body', message: issue.message }`.
- **Central `errorHandler(err, req, res, next)`:**
  - `AppError` → its status/code/message/details.
  - `ZodError` (defensive) → 400 `VALIDATION_ERROR`.
  - Mongoose `ValidationError` → 400 `VALIDATION_ERROR` with field details.
  - Mongoose `CastError` → 400 `VALIDATION_ERROR` (e.g. invalid ObjectId/category param).
  - Mongo duplicate key `11000` → 409 `CONFLICT` ("Resource already exists").
  - `MulterError`: `LIMIT_FILE_SIZE` → 413 `PAYLOAD_TOO_LARGE`; others → 400 `VALIDATION_ERROR`.
  - `JsonWebTokenError` / `TokenExpiredError` → 401 (if they reach here).
  - Payload too large (`entity.too.large`) → 413 `PAYLOAD_TOO_LARGE`.
  - Anything else → 500 `INTERNAL_ERROR` with generic message; logs name/message/stack via `console.error`.
  - Responses are always JSON envelopes; no HTML error pages.
- **`notFound`** middleware returns `404 NOT_FOUND` for unmatched routes.
- **Validation rules summary:**
  - Strings are trimmed; emails lowercased; optional text fields normalize `""`/missing to `null`.
  - `nextRenewalDate` is strict `YYYY-MM-DD`, validated as a real calendar date and converted to UTC midnight.
  - Query booleans/numbers are validated as such; pagination coerced from strings where applicable.
  - PATCH bodies require at least one known field.
  - CSV cell values are parsed as strings then validated with the same field rules.
- **Client-side error handling:** forms show inline server errors per field (when `details` exist) and a general message otherwise; page loads show an error panel with a Retry button; mutations show error toasts; 401 logs out.

---

## 10. Technical decisions and trade-offs

| # | Decision | Rationale | Alternative considered / rejected |
|---|---|---|---|
| 1 | Modular monolith (React SPA + Express API + MongoDB) | Matches target scale, simple to run/test/deploy, no unnecessary infrastructure | Microservices, serverless functions (more moving parts) |
| 2 | Server in CommonJS; client in ESM | Jest + Supertest + `mongodb-memory-server` work without ESM loader flags; Vite expects ESM | ESM server (extra Jest configuration friction) |
| 3 | Custom UTC date helpers instead of `date-fns` for month rolling | `date-fns` `addMonths` operates in local time and can shift UTC-midnight dates on non-UTC machines; the helpers are ~40 lines and fully unit-tested | `date-fns` + timezone adapter (extra dependency for two functions) |
| 4 | Date-only fields as `YYYY-MM-DD` in the API | Eliminates timezone off-by-one bugs on the client and in CSV round trips | Full ISO timestamps for calendar dates |
| 5 | `PATCH /subscriptions/:id` for updates | Real partial updates (status toggles, editing one field) with clear semantics | `PUT` partial semantics (ambiguous) or full replace (forces clients to resend every field) |
| 6 | Register returns a session token | One-step onboarding; avoids an immediate second request | Register then redirect to login |
| 7 | Registration rules: password 8–72; single login message | Simple, secure defaults without frustrating composition rules; no account enumeration on login | Strict character-class rules, distinct "email not found" error |
| 8 | Renewal engine via daily cron **and** throttled lazy refresh | Free hosts sleep and miss cron; lazy refresh makes the next request correct, throttle keeps it cheap, unique index keeps it idempotent | Cron only (stale data after sleep) or sweep on every request (wasteful) |
| 9 | Notification upsert refreshes `message`, preserves `readAt` | Relative wording ("in 3 days") stays accurate on later days without duplicate alerts | Create-once messages go stale; hard-coding absolute dates loses the friendly wording |
| 10 | Notifications regenerated on subscription update; deleted on delete/cancel | Prevents alerts referencing stale names, dates or cancelled tools | Leaving stale alerts until they expire |
| 11 | Budget status computed server-side; ratio rounded to 6 dp before classification | Consistent across clients and tests; avoids floating-point boundary flakiness | Computing in the UI from raw totals; raw float comparison |
| 12 | Money stored as `Number`, rounded only at output | Simple for display-only single-currency amounts; matches spec | Integer minor units or `Decimal128` (more complexity for normalization by 3/12) |
| 13 | CSV header matched by name, case-insensitive, unknown columns ignored; unknown categories rejected | Spreadsheet-friendly imports with predictable validation | Fixed column order (brittle); silently mapping unknown categories to `Other` (hides data errors) |
| 14 | Formula-injection escaping on export | Defends accounting users opening exports in Excel/Sheets | Raw values (risk of formula execution) |
| 15 | Currency is display-only per account | Keeps the model simple; no FX source or historical rates needed | Multi-currency with conversion (out of scope) |
| 16 | Plain CSS with custom properties, Plus Jakarta Sans via `@fontsource-variable/plus-jakarta-sans` | Exact control over the Dock-inspired visual language with zero styling dependencies; fonts load offline; the geometric sans mirrors the reference site's friendly premium tone | Tailwind (extra build layer and utility noise for a bespoke design), CSS-in-JS (runtime cost) |
| 17 | Plain `<dialog>` for modals | Native focus trapping, Escape handling and backdrop with minimal code | Custom modal with manual focus management (more bugs) |
| 18 | Axios + per-page fetching, no React Query/Redux | Pages have few, independent requests; local state is sufficient | Global cache/state libraries (unneeded abstraction) |
| 19 | In-memory per-user throttle map | One sweep per user per UTC day is enough; duplicates are harmless on restart | Persisted throttle collection (extra writes/complexity) |
| 20 | Rate limiter disabled in tests | Tests should not depend on auth call counts or timers | Time-travel tests for rate limiting (slow, brittle) |
| 21 | Seed script rebuilds demo user's data | Repeatable screenshots/demos and manual testing | Accumulating duplicate sample data |
| 22 | Deployment target: single Vercel project serving the SPA + serverless Express API, with MongoDB Atlas | One free hosting account, same-origin API (no CORS in production), SPA and API versioned together; code stays portable to a long-running host | Separate API host + Vercel client (two dashboards, CORS setup); still supported as an alternative |
| 23 | Serverless-safe renewal: cached DB connection, `CRON_ENABLED=false` on Vercel, lazy refresh as primary, optional secret-protected cron endpoint for Vercel Cron | In-process timers do not survive serverless invocations; lazy refresh already guarantees correctness; the endpoint enables daily background sweeps where the plan allows | Assuming `node-cron` runs on serverless (unreliable) or requiring an external cron service |
| 24 | Vercel function entry at root `api/index.js` reusing `server/src/app.js` | No duplicate Express code; `server.js` remains for local/long-running use; DB connection promise cached on `globalThis` | Duplicating route logic in `/api` handlers |

---

## 11. Testing strategy

- **Server tests:** Jest + Supertest + mongodb-memory-server. 19 suites and 308 tests cover auth and security (rate limits, HS256-only JWT verification, pagination cap), subscriptions and user scoping, analytics, budgets, renewal rolling and notifications, CSV import/export round trips, receipt parsing, bank statement recurrence detection, Gmail OAuth with mocked Google endpoints (including browser-cookie binding, transient failures and dedicated token keys), environment validation, token encryption, the Vercel serverless handler and scheduler endpoint protection. Coverage target: at least 70% statements on services, middleware and utils, measured with `npm run test:coverage`.
- **Client tests:** Vitest covers formatting, error normalisation, subscription and profile helpers, CSV helpers and discovery helpers (6 files, 66 tests).
- **Browser QA and demo:** Playwright runs 78 checks against the running app and live database at desktop and mobile widths (360, 390 and 1440 px). Checks cover the full signup-to-tracking journey, receipt and statement discovery, duplicate handling, budgets, notifications, settings and currency, CSV import/export, data isolation, real logo rendering, responsive overflow, and the absence of developer-facing configuration text in the UI. The demo video and subtitle file in `docs/demo/` are generated from a Playwright recording.

---

## 12. UI design system (Dock-inspired refresh)

The public homepage and app UI follow the visual language of the Dock reference site shared for this project, adapted to a subscription tracker:

- **Surfaces:** frosted white and soft blue page background; pure white cards with hairline borders and soft elevation; pastel metric and summary cards (blue, lavender, mint, lemon); cream panels for secondary content and illustrations.
- **Primary action:** electric cobalt `#0068f9` is the only filled action color. Violet, green and amber are used for data accents and status, never as competing CTA colors. Buttons and navigation items are fully rounded pills.
- **Typography:** Plus Jakarta Sans (variable, self-hosted) with tight display tracking, relaxed body leading and tabular numerals for money values.
- **Homepage:** centered hero headline, soft gradient background, pill action buttons, tabbed product preview inside a rounded browser frame, pastel metric cards, connector orbit with real brand logos, feature cards with mini product visuals and an FAQ.
- **Brand logos:** real SVG marks for 82 services in `client/public/logos`, rendered through `ServiceLogo` with a tinted monogram fallback for services without a bundled mark (ahrefs, mailerlite, convertkit, beehiiv, amplitude, segment, heap, hotstar, hulu, kindle-unlimited).
- **Tokens only:** every color, gradient, shadow, radius, space and type token lives in `client/src/styles/tokens.css`. Component and layout stylesheets contain no raw palette values outside that file.
- **CSS layers:** `tokens.css` -> `base.css` -> `components.css` -> `layout.css` -> `connections.css` -> `refresh.css` -> `home.css`. One styling approach only: hand-written CSS, no Tailwind or CSS-in-JS.
- **Responsive behaviour:** 1200 px content width; metric cards become a compact 2x2 grid below 720 px; dashboard, connectors, review fields and settings stack cleanly on mobile; 360 px and 390 px views have no horizontal overflow.
- **Accessibility:** native `<dialog>` modals with autofocus and Escape close, skip link, focus-visible rings, labelled inputs and progress bars, status labels that never rely on color alone, and `prefers-reduced-motion` support.
- **Copy rules:** plain, specific, user-facing language. No em dashes, no marketing buzzwords, and no developer setup details (environment variable names, scripts, provider internals) in the interface. Gmail sync appears only when it is actually available.
