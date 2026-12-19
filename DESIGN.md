# Duely — Technical Design & UI Design System

> Technical design reference for Duely (architecture, database, API, data flows, security, error handling, technical decisions) **and** the source of truth for the app's visual language and UI behaviour.
> Scope, features and business rules live in [`DUELY_MASTER_DOC.md`](./DUELY_MASTER_DOC.md). Where this document and the master document overlap, this document wins on architecture/API/DB/UI details and the master document wins on scope and business semantics.

---

## 1. Overview and design principles

Duely is a **modular monolith**: one React SPA talking to one Express API backed by one MongoDB database. The design optimizes for clarity, correctness and low operational cost over abstraction.

1. **Thin controllers, tested services.** Controllers parse HTTP input and shape responses. Business logic (normalization, analytics, renewal sweeping, budget classification, CSV processing) lives in `services/` and pure helpers in `utils/`.
2. **Validate at the edge, enforce in the model.** Zod schemas validate every request; Mongoose adds schema-level validation and indexes as a second line of defense.
3. **Scope everything by user.** Every query includes `userId` from the verified JWT. There are no cross-user endpoints.
4. **UTC everywhere.** Date-only values are stored as UTC midnight and travel as `YYYY-MM-DD` strings. No local-time date parsing.
5. **Idempotent background logic.** The renewal engine can run any number of times, from cron or lazily from requests, with the same result.
6. **UI first.** The visual language is warm, light and confident (cream canvas, cobalt actions, pill buttons, soft cards) and is implemented with a small set of design tokens and shared CSS classes — no UI framework.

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

- **Client:** React 18 + Vite, React Router, Axios, Recharts, plain CSS with custom properties. Deployed as static files (Vercel).
- **Server:** Node.js 20+, Express 4, Mongoose 8, Zod, JWT, bcryptjs, helmet, cors, express-rate-limit, node-cron, multer, csv-parse, csv-stringify. Runs as a long-lived Node process locally and can be deployed as a Vercel serverless function through `api/index.js` (section 3.6).
- **Database:** MongoDB — Atlas in deployment, local MongoDB or `mongodb-memory-server` in development/tests.

### 2.2 Repository structure

```
Duely/
├── DUELY_MASTER_DOC.md        # main specification
├── DESIGN.md                  # this document
├── CODE0_USAGE.md             # verified Code0 activity record
├── README.md                  # setup, run, tests, screenshots, limitations
├── plans/                     # roadmap, progress tracker
├── vercel.json                # Vercel build, SPA rewrites, optional cron
├── api/index.js               # Vercel serverless entry (cached DB connect + Express app)
├── server/
│   ├── package.json, jest.config.js, .env.example
│   └── src/
│       ├── app.js             # Express app (no listen, testable)
│       ├── server.js          # env check, DB connect, cron, listen, graceful shutdown
│       ├── config/            # env.js, db.js
│       ├── models/            # User.js, Subscription.js, Budget.js, Notification.js
│       ├── schemas/           # Zod: common.js, auth.schema.js, subscription.schema.js,
│       │                      #      budget.schema.js, csv.schema.js
│       ├── routes/            # index.js + per-resource routers
│       ├── controllers/       # HTTP only, one per resource
│       ├── services/          # auth, subscription, analytics, budget, renewal,
│       │                      # notification, csv
│       ├── middleware/        # auth.js, validate.js, upload.js, rateLimit.js,
│       │                      # errorHandler.js, notFound.js
│       ├── jobs/              # renewal.job.js (cron wiring)
│       ├── utils/             # AppError.js, asyncHandler.js, dates.js, money.js, serialize.js
│       ├── scripts/seed.js    # idempotent demo data script
│       └── tests/             # unit/, integration/, setup/ (memory server + DB helper)
└── client/
    ├── package.json, vite.config.js, index.html, .env.example
    ├── public/duely-import-template.csv
    └── src/
        ├── main.jsx, App.jsx
        ├── api/               # client.js (axios + interceptors) + resource modules
        ├── context/           # AuthContext.jsx, ToastContext.jsx
        ├── hooks/             # useClickOutside.js, useNotifications.js
        ├── layouts/           # AuthLayout.jsx, AppLayout.jsx
        ├── components/        # Icon, Modal, ConfirmDialog, StatusBadge, EmptyState, Spinner,
        │                      # Pagination, PageHeader, NotificationBell, SpendByCategoryChart,
        │                      # BudgetProgress, SubscriptionForm, SubscriptionTable
        ├── pages/             # Login, Register, Dashboard, Subscriptions, Budgets,
        │                      # ImportExport, Settings, NotFound
        ├── utils/             # constants.js, format.js, errors.js (+ format.test.js)
        └── styles/            # tokens.css, base.css, components.css, layout.css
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
| `jobs/renewal.job.js` | `startRenewalJob()` — schedules `renewal.service.sweepAll` with `node-cron` in UTC |
| `scripts/seed.js` | Rebuilds demo account data; prints demo credentials |

### 3.3 Configuration and startup

- `config/env.js` loads `dotenv` and exports typed values: `NODE_ENV`, `PORT` (5000), `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN` (7d), `CLIENT_ORIGIN` (comma-separated allowlist), `CRON_SCHEDULE` (`0 6 * * *`), `CRON_ENABLED` (`true`), `CRON_SECRET` (optional).
  - In `test`: safe defaults (`JWT_SECRET=test-secret`) and no required DB URI (tests connect to the memory server).
  - In non-test: `MONGODB_URI` and `JWT_SECRET` are required; in production `JWT_SECRET` must be ≥ 16 chars and not the example value. `CRON_ENABLED` defaults to `false` when running on Vercel (`process.env.VERCEL`) unless explicitly set.
- `config/db.js`: `connectDb(uri)` wraps `mongoose.connect(uri)` and caches the connection promise on `globalThis.__duelyDbPromise` so serverless invocations reuse a warm connection; resolves immediately when `mongoose.connection.readyState === 1`; clears the cache on connection failure/close so the next call retries.
- `server.js`: validates env → connects Mongoose → starts HTTP server → starts cron (if enabled) → on `SIGINT`/`SIGTERM` stops cron, closes HTTP server and Mongoose connection; exits non-zero on startup failure.
- `app.js`: builds and exports the Express app without listening so Supertest can import it directly.
- `app.set('trust proxy', 1)` when `NODE_ENV=production` (correct client IPs for rate limiting behind Vercel/Render proxies).
- CORS: origin callback allows any origin in `CLIENT_ORIGIN` (comma-separated), plus requests without an `Origin` header (curl, same-origin, server-to-server). Methods `GET,POST,PUT,PATCH,DELETE,OPTIONS`; allowed headers `Content-Type, Authorization`; `Content-Disposition` exposed for CSV filename.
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

- **Throttled callers (`ensureFreshForUser`)** — `GET /analytics/summary`, `/analytics/by-category`, `/analytics/upcoming`, `GET /budgets`, `GET /notifications`, and `PATCH /auth/me` (forced when `alertDays` changes).
- **Forced callers** — subscription create/update (after deleting that subscription's notifications) and CSV import.
- **Cron** — `jobs/renewal.job.js` schedules `sweepAll()` at `CRON_SCHEDULE` in UTC when `CRON_ENABLED=true` (long-lived processes only). `sweepAll()` takes distinct `userId` values from active subscriptions and runs `sweepUser` sequentially, logging a summary and catching errors so a failure never crashes the process.
- **Protected cron endpoint** — `GET|POST /internal/cron/renewals` exists for external schedulers such as Vercel Cron. If `CRON_SECRET` is not configured the route returns `404`; a missing/wrong `Authorization: Bearer <CRON_SECRET>` (or `x-cron-secret`) returns `401`; on success it runs `sweepAll()` and returns `{ rolled, cancelled, notified, users }`. The secret is compared with `crypto.timingSafeEqual`.
- **Why three triggers?** Hosts may sleep (free tiers) or be serverless (Vercel, where in-process timers do not survive between requests). The lazy refresh runs before any data the user sees, so the app is correct on the next visit even after days offline. Throttling keeps it to one sweep per user per UTC day; the engine is idempotent, so extra runs from cron or the protected endpoint are harmless.

### 3.6 Deployment design (Vercel + MongoDB Atlas)

**Preferred: one Vercel project (SPA + serverless API, same origin).**

- Root `vercel.json`:
  - Installs/builds the client (`npm --prefix client install` and `npm --prefix client run build`) and serves `client/dist` as static output with SPA fallback (`/((?!api/).*)` → `/index.html`).
  - Routes `/api/*` to the serverless function `api/index.js` (Express handles `/api/v1/...` unchanged; the function passes the original URL to Express).
  - Optional `crons` entry: `GET /api/v1/internal/cron/renewals` daily, authorized with `CRON_SECRET` (Vercel sends `Authorization: Bearer $CRON_SECRET` when the env var is configured).
- Root `api/index.js`: calls `connectDb(process.env.MONGODB_URI)` (cached) then delegates to the Express app from `server/src/app.js`. Express's `app` is itself a `(req, res)` handler, so `module.exports = async (req, res) => { await connectDb(); return app(req, res); }`.
- Client build uses `VITE_API_URL=/api/v1` (relative, same origin → no CORS needed in this setup).
- Vercel environment variables: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_ORIGIN=https://<project>.vercel.app`, `CRON_ENABLED=false`, optional `CRON_SECRET`.
- Serverless consequences: no assumption of long-lived cron (lazy refresh is the source of truth), in-memory rate-limit counters and renewal throttles are per warm instance (harmless because the engine is idempotent), and DB connections are cached per warm instance.
- Function bundle: `api/index.js` requires `../server/src/app`, which pulls in server dependencies; Vercel traces `require` graphs from the entry file. `server/package.json` dependencies must therefore be installed during the Vercel build too (build command runs `npm install` in both `client/` and `server/`). If dependency tracing misses dynamic files, add `includeFiles`/`functions` config; verify with a preview deployment.

**Alternative: two projects** — client on Vercel (`VITE_API_URL=https://<api-domain>/api/v1`, CORS origin set to the Vercel domains) and the API either as a second Vercel project rooted at the repo (using the same `api/index.js` and Express app) or on a long-running host (Render/Railway) where `CRON_ENABLED=true` can be used. Nothing in the codebase depends on the single-project layout.

**Database:** MongoDB Atlas free cluster (`MONGODB_URI`), network access configured for Vercel's serverless egress (`0.0.0.0/0` is common for demos, with a dedicated least-privilege DB user and a strong password). Database name `duely`.

### 3.5 Seed script

`npm run seed` (in `server/`) connects with `MONGODB_URI`, upserts the demo user (`demo@duely.app` / `DemoPass123!`, overridable via `SEED_DEMO_EMAIL` / `SEED_DEMO_PASSWORD`), deletes and recreates that user's subscriptions, budgets and notifications with dates relative to today (some renewals in 1–7 days, some in 10–25 days, mixed cycles), then runs `sweepUser`. Budgets are set so the dashboard shows one `ok`, one `warning` and one `exceeded` budget. It is safe to re-run.

---

## 4. Frontend design

### 4.1 Stack and structure

- **React 18** with **Vite** (ESM), **React Router** (declarative routes), **Axios**, **Recharts**, **@fontsource-variable/inter** (self-hosted Inter substitute for Roobert).
- **Styling:** hand-written CSS, one approach only: `tokens.css` (custom properties) → `base.css` (reset, typography, utilities) → `components.css` (reusable classes) → `layout.css` (shell, auth, page grids). Components use semantic classes and tokens; no Tailwind, no CSS-in-JS, no hard-coded palette values outside `tokens.css` (chart colors reference CSS variables).
- **Icons:** small inline SVG set in `components/Icon.jsx` (monoline, `currentColor`, 1.75 stroke) — no icon dependency.

### 4.2 Routing and guards

| Route | Component | Guard |
|---|---|---|
| `/login`, `/register` | `LoginPage`, `RegisterPage` (`AuthLayout`) | `PublicOnly`: redirect signed-in users to `/dashboard` |
| `/` | `AppLayout` | `Protected`: while session bootstraps show a full-page loader; if anonymous redirect to `/login` (remembering `from`) |
| `/dashboard` (index), `/subscriptions`, `/budgets`, `/import-export`, `/settings` | pages | inside `Protected` |
| `*` | `NotFoundPage` | public |

`Protected` renders an `<Outlet />` inside `AppLayout`; `PublicOnly` renders `<Outlet />` when anonymous.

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
- Resource modules (`auth.api.js`, `subscriptions.api.js`, `analytics.api.js`, `budgets.api.js`, `notifications.api.js`, `csv.api.js`) return unwrapped data: `res.data.data` (and `meta` where needed).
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
| `SubscriptionForm` | Create/edit form with client validation, server field errors, pending state. |
| `SubscriptionTable` | Responsive table (cards on mobile via CSS + `data-label`) with edit/delete actions. |

### 4.6 Client utilities

- `utils/format.js`: `formatMoney(amount, currency)` via `Intl.NumberFormat` (max 2 fraction digits); `formatDateOnly('YYYY-MM-DD')` via manual month names (never `new Date('YYYY-MM-DD')`); `formatDateTime(iso)`; `relativeDueLabel(daysUntil)`; `initials(name)`.
- `utils/constants.js`: category list (canonical order), statuses, cycles, currencies, `CATEGORY_COLOR_VAR` mapping, `CYCLE_LABELS`.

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

Methods: `comparePassword(candidate)` using `bcrypt.compare`; pre-save hook hashing with `bcryptjs` (cost 10) only when `passwordHash` is modified (accepts plain `password` via service). Prefer explicit hashing in `auth.service.js` and storing `passwordHash` directly — no virtual password complexity in the model.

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
| `PAYLOAD_TOO_LARGE` | 413 | JSON body > 100 kB or CSV file > 1 MB |
| `RATE_LIMITED` | 429 | Auth rate limit exceeded (20 requests / 15 min / IP) or authenticated API limit exceeded (300 requests / 15 min per user) |
| `INTERNAL_ERROR` | 500 | Unexpected failure; generic message, details logged server-side only |

### 6.2 Endpoint reference

| Method | Path | Auth | Purpose | Success | Errors |
|---|---|---|---|---|---|
| GET | `/health` | no | Liveness check | 200 | — |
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
| GET, POST | `/internal/cron/renewals` | cron secret | Run the renewal sweep for external schedulers (Vercel Cron). Disabled (404) unless `CRON_SECRET` is set | 200 | 401, 404 |

Notes:
- `/analytics/summary|by-category|upcoming`, `/budgets` (GET) and `/notifications` (GET) call `ensureFreshForUser(req.user.id)` before computing.
- `PATCH /auth/me` forces a refresh when `alertDays` changes.
- Auth rate limiter applies to `/auth/register` and `/auth/login` only (20 requests / 15 min / IP); authenticated routers apply `userApiLimiter` (300 requests / 15 min keyed by `req.user._id`) after `auth`.

### 6.3 Payloads and response shapes

**Register** — `POST /auth/register`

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

**Login** — `POST /auth/login` with `{ "email", "password" }` → `200` with the same `{ token, user }` data.

**Profile** — `GET /auth/me` → `200` `{ user }`. `PATCH /auth/me` body: any subset of `{ "name": "…", "currency": "USD", "alertDays": 14 }` (at least one) → `200` `{ user }`.

**Create subscription** — `POST /subscriptions`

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

**Update subscription** — `PATCH /subscriptions/:id` with any subset of editable fields (e.g. `{ "status": "paused" }` or `{ "cost": 5000, "notes": null }`). At least one field is required. Returns the updated subscription.

**List subscriptions** — `GET /subscriptions?page=1&limit=10&q=git&category=Dev%20Tools&status=active&sort=-cost`

```json
{
  "success": true,
  "data": [ /* subscription objects */ ],
  "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 }
}
```

Defaults: `page=1` (max 1000), `limit=10` (max 100), `sort=nextRenewalDate` (ascending). `totalPages = Math.ceil(total / limit)`. The page cap bounds `skip` to at most ~100k documents (10M skipped rows would be a cheap DoS).

**Analytics summary** — `GET /analytics/summary`

```json
{ "success": true, "data": { "monthlyTotal": 12450.5, "yearlyProjection": 149406, "activeCount": 9 } }
```

**Analytics by category** — `GET /analytics/by-category`

```json
{
  "success": true,
  "data": [
    { "category": "Dev Tools", "monthlySpend": 5400, "count": 3 },
    { "category": "Design", "monthlySpend": 2100.33, "count": 2 }
  ]
}
```

**Upcoming renewals** — `GET /analytics/upcoming?days=30` → subscription objects plus `"daysUntil": 3`, sorted by date ascending.

**Budgets** — `GET /budgets` (ordered by the canonical category order):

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

**Notifications** — `GET /notifications`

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

**CSV import** — `POST /import/csv` (`multipart/form-data`, field `file`)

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

**CSV export** — `GET /export/csv` → `200`, `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="duely-subscriptions-2026-12-19.csv"`, UTF-8 BOM, canonical header, all subscriptions ordered by `createdAt` ascending.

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
- **Scheduler endpoint:** `/internal/cron/renewals` returns `404` when `CRON_SECRET` is unset; otherwise requires `Authorization: Bearer <CRON_SECRET>` (or `x-cron-secret`), compared with `crypto.timingSafeEqual`; wrong/missing secret → `401 UNAUTHORIZED`. It runs only the idempotent sweep and exposes no user data.
- **Secrets:** only in `server/.env` (git-ignored) and the hosting provider's environment settings; `.env.example` holds placeholders. The client only knows the API URL.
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
| 16 | Plain CSS with custom properties, Inter via `@fontsource-variable/inter` | Exact control over the Dock visual language with zero styling dependencies; fonts load offline; Inter is the documented open substitute for Roobert | Tailwind (extra build layer and utility noise for a bespoke design), CSS-in-JS (runtime cost) |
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

- **Framework:** Jest + Supertest + `mongodb-memory-server` (global setup starts one in-memory MongoDB for the run; each test file connects to its own randomly named database; collections are cleared between tests; unique indexes are ensured via `Model.init()` before tests).
- **Unit tests (no DB):**
  - `money.test.js` — `toMonthly` for each cycle, zero, decimals; `round2`; `classifyBudget` at 79.9%, 80%, 100%, 100.01%, zero, and float-noise cases.
  - `dates.test.js` — parsing/formatting `YYYY-MM-DD`, invalid dates, `addMonthsUTC` (Jan 31 → Feb 28 / Feb 29 leap year, Dec → Jan year wrap, day clamp), multi-cycle rolling, `diffInDaysUTC`, window boundaries.
  - `csvRows.test.js` — good row, missing required fields, unknown category, bad enum, negative/non-numeric cost, bad/impossible date, boolean/enum coercion, defaults.
- **Integration tests (API + DB):**

  | Area | Cases |
  |---|---|
  | Auth | Register 201 (+ auto-login payload), duplicate email 409, weak password 400, invalid email 400, unknown field 400, login 200, wrong password/unknown email 401 with the same message, `GET /auth/me` ok, missing/invalid/expired token 401, `PATCH /auth/me` updates and validates, passwordHash never returned |
  | Subscriptions | Create 201 with computed `monthlyCost` and date-only `nextRenewalDate`; validation errors 400; list pagination, category/status filters, search `q` (including regex-special characters), sort variants; get own; PATCH partial update + clear optional field; delete 204 and cascade notifications; **another user's id → 404**; invalid id → 400; user's list never contains another user's items |
  | Analytics | Summary with mixed cycles equals hand-computed values; paused/cancelled excluded; empty account returns zeros/empty; by-category values and ordering; upcoming window boundaries (today included, end date included, +1 day excluded), `daysUntil`, invalid `days` 400 |
  | Budgets | Upsert create then update; unique category per user (same category allowed for another user); thresholds and percentUsed; remove 204/404; live spend excludes inactive; empty list |
  | Renewals & notifications | Past auto-renew rolls forward (multiple missed cycles, month-end); past non-auto-renew becomes cancelled; future untouched; alerts created inside `alertDays` inclusive; running the engine twice creates no duplicates; read state preserved across refresh; message wording (today/tomorrow/in N days, renews/expires); deleting/editing a subscription keeps notifications consistent; mark one read, mark all read, cross-user 404 |
  | CSV | Valid file imports and normalizes; partial failures report exact rows/errors; unknown category rejected; wrong MIME/extension 400; empty file 400; missing required header 400; >500 rows 400; >1 MB 413 (if feasible quickly with buffer); headers in different order/case; export content-type, header, row values, formula escaping, **export → import round trip** |
  | Health | `GET /health` returns ok |
  | Scheduler endpoint | Unset `CRON_SECRET` → 404; wrong secret → 401; correct secret → 200 with sweep counts (tested with an active subscription due soon) |

- **Frontend tests:** Vitest unit tests for `utils/format.js` (money formatting per currency, date-only formatting without timezone shift, initials) and possibly `errors.js`.
- **End-to-end / manual verification:** browser walkthrough of register → add/edit/delete subscriptions → dashboard totals vs hand calculation → budgets statuses → notification read actions → CSV import (with bad rows) and export → settings → logout/login; responsive check at mobile width; screenshots captured for the README.
- **Coverage target:** ≥ 70% statements on `src/services/**`, `src/middleware/**`, `src/utils/**` (excluding seed script), measured with `npm run test:coverage`. Run `npm test` with one command.

---

## 12. UI design system — "Dock" adapted for Duely

> *Sunlit cream paper, cobalt pulse.* The original style reference was extracted from a marketing site ("Dock"). Its **visual language** is preserved — warm cream canvas, cobalt as the only filled action color, pill buttons, hairline borders, soft cards, tight display type — while its marketing sections (hero, pricing table, footer, customer logos) are replaced by layouts for Duely's application screens. Contradictions in the source extraction (e.g. "no distinct CTA color") were resolved in favour of the component specs: **cobalt `#0068f9` is the primary action color.**

### 12.1 Principles

- **Cream, not white, is the canvas.** Page background `#faf9f7`; cards step up through ivory `#fbfaf7` to pure white. Elevation comes from lightness steps and hairline borders, not heavy shadows.
- **One filled action color: electric cobalt `#0068f9`.** Hover/pressed `#024bb1`. Violet `#6736eb` is a decorative/stat accent only, never for CTAs or links.
- **Soft capsules.** 16 px radius for cards and images, 48 px (pill) for buttons and active nav items, 100 px for badges, 12 px for inputs, 24 px for dialogs. No 4/6 px radii.
- **Confident type.** Inter (open substitute for Roobert) with tight display leading (1.06–1.09) and relaxed body leading (1.5–1.56). Large numbers are a feature: the monthly burn is the visual hero of the dashboard.
- **Featherlight chrome.** 1 px `#efefef` borders, subtle multi-layer card shadow, generous whitespace, minimal monoline icons.
- **Color never carries meaning alone.** Status badges pair color with a text label; chart slices are labelled in a legend list and tooltip.

### 12.2 Color tokens

**Core palette (from the source reference)**

| Token | Value | Role in Duely |
|---|---|---|
| `--color-canvas-cream` | `#faf9f7` | Page background, hover fills |
| `--color-surface-ivory` | `#fbfaf7` | Soft card surfaces, gradient card tops |
| `--color-pure-white` | `#ffffff` | Cards, navbar, inputs, modal |
| `--color-lavender-mist` | `#f4f0ff` | Active nav pill, icon washes, highlight tags |
| `--color-powder-blue` | `#d6e4f1` | Subtle blue dividers, auth gradient zone |
| `--color-ink-charcoal` | `#121722` | Primary text, headings, icons |
| `--color-deep-ink` | `#1d1d1d` | Secondary dark text |
| `--color-mid-graphite` | `#2d2d2d` | Dark neutral fills (rare) |
| `--color-slate-gray` | `#777c86` | Decorative secondary text, chart axes |
| `--color-steel-gray` | `#a5a5a5` | Disabled text, decorative strokes only (not body copy) |
| `--color-hairline` | `#efefef` | All 1 px borders and dividers |
| `--color-faint-gray` | `#cccccc` | Subdued control borders, icon strokes |
| `--color-electric-cobalt` | `#0068f9` | Primary buttons, links, focus, active states, brand |
| `--color-deep-cobalt` | `#024bb1` | Hover/pressed cobalt, visited link states |
| `--color-cerulean` | `#0074dd` | Supporting blue (chart token, auth gradient) |
| `--color-vivid-violet` | `#6736eb` | Decorative accent, forecast/stat numbers, chart token |
| `--color-forest` | `#046645` | Supporting green; success status text/icon |

**App extensions (semantic + accessible text)**

| Token | Value | Role |
|---|---|---|
| `--color-ink-muted` | `#5f6672` | Secondary body text and metadata (AA contrast on white/cream; replaces slate gray for small copy) |
| `--color-ink-subtle` | `#858b96` | Placeholder text, timestamps where non-essential |
| `--color-success` | `#046645` | "ok" / active / success text and icons |
| `--color-success-soft` | `#e7f4ee` | Success badge background |
| `--color-warning` | `#8a5a00` | "warning" text and icons |
| `--color-warning-soft` | `#fff4d9` | Warning badge background |
| `--color-warning-solid` | `#d99a00` | Warning progress fill |
| `--color-danger` | `#b42318` | "exceeded", errors, destructive text |
| `--color-danger-soft` | `#fdecea` | Error/danger badge background |
| `--color-danger-solid` | `#d92d20` | Exceeded progress fill |
| `--color-info-soft` | `#eaf3ff` | Informational banner/icon background |
| `--color-overlay` | `rgba(18, 23, 34, 0.45)` | Modal backdrop |
| `--shadow-focus` | `0 0 0 3px rgba(0, 104, 249, 0.30)` | Keyboard focus ring |

**Chart palette (stable category mapping)**

| Token | Value | Category |
|---|---|---|
| `--chart-1` | `#0068f9` | Cloud |
| `--chart-2` | `#6736eb` | Dev Tools |
| `--chart-3` | `#0e8a8a` | Design |
| `--chart-4` | `#c47a06` | Communication |
| `--chart-5` | `#c2416b` | Marketing |
| `--chart-6` | `#046645` | Analytics |
| `--chart-7` | `#0074dd` | Security |
| `--chart-8` | `#64748b` | Other |

### 12.3 Typography

- **Family:** `'Inter Variable'` (self-hosted via `@fontsource-variable/inter`) with system-ui fallback. Source font Roobert is commercial and not bundled; Inter is the documented open substitute. `--font-sans: 'Inter Variable', 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;`
- **Weights:** 400 regular, 500 medium, 600 semibold, 700 bold. `font-feature-settings: 'kern' 1, 'cv11' 1`; `-webkit-font-smoothing: antialiased`.
- **Scale tokens:** keep the source scale (`caption` 13, `body` 16, `subheading` 18, `heading-sm` 20, `heading` 24, `heading-lg` 40, `heading-xl` 48, `display` 57, `display-lg` 84). Add `--text-label: 14px` for dense controls/tables.
- **Usage in the app:**

| Role | Size / weight / leading | Notes |
|---|---|---|
| Auth brand headline | `clamp(40px, 5vw, 57px)` / 600 / 1.09 | Tracking `-0.02em`; ink charcoal |
| Page title | 40 px desktop (32 px ≤ 640 px) / 600 / 1.25 | Ink; one per page |
| Metric number | 40 px / 600 / 1.15 | Cobalt primary metric; violet secondary |
| Section title | 20–24 px / 600 / 1.33 | Card headings |
| Body | 15–16 px / 400 / 1.56 | Ink or ink-muted |
| Labels | 13–14 px / 500–600 | Ink; 6 px gap to input |
| Helper / error text | 13 px / 400 / 1.5 | Ink-muted / danger |
| Table header | 12 px / 600 / uppercase / tracking `0.077em` | Ink-muted |
| Eyebrow / nav group label | 12–13 px / 600 / uppercase / tracking `0.077em` | Cobalt or ink-muted |

### 12.4 Spacing, radii, elevation, layout

- **Spacing:** 8 px base — 8, 16, 24, 32, 40, 48, 64, 80, 88. Cards use 24 px padding (20 px on small screens); page sections use 24–32 px vertical gaps; auth brand panel uses 40–64 px.
- **Radii:** cards/images 16 px; buttons/nav pills 48 px; badges/pills 100 px; inputs/selects/textareas 12 px; modals 24 px; icon buttons circular (`50%` / 60 px token); avatars circular.
- **Shadows:**
  - subtle: `rgba(0,0,0,0.07) 0 1px 1px 0, rgba(0,0,0,0.04) 0 -1px 1px 0 inset, rgba(0,0,0,0.14) 0 0 0 0.5px inset`
  - lg: `rgba(0,0,0,0.04) 0 20px 20px -8px`
- **Layout:** content max-width 1200 px centered; desktop horizontal padding 32 px, mobile 16 px; navbar height 68 px sticky at top; dashboard grid 12 columns (gap 24 px).
- **Gradients:** only two places — the auth brand panel (cream → powder blue → lavender mist with a soft cobalt glow in the lower corner) and the dashboard onboarding hero card (soft cream-to-blue wash). Never on regular cards or data panels.

### 12.5 Components

**Buttons** (`.btn` base: inline-flex, center, gap 8 px, height 42 px, padding 0 20 px, radius 48 px, font 15 px / 500, transition 150 ms, white-space nowrap)

| Variant | Rest | Hover | Use |
|---|---|---|---|
| `.btn--primary` | cobalt bg, white text | deep cobalt bg | One main action per view |
| `.btn--ghost` | white bg, ink text, 1 px hairline border | canvas-cream bg, powder-blue border | Secondary actions |
| `.btn--danger` | white bg, danger text, 1 px `#f2c6c2` border | danger-soft bg | Destructive confirmation (no second filled color) |
| `.btn--text` | transparent, ink-muted/cobalt text | ink/canvas-cream bg | Inline/tertiary actions |
| `.btn--sm` | height 34 px, padding 0 14 px, font 13–14 px | — | Table/row actions |
| `.btn--icon` | 36–40 px square, circular, ghost border | canvas-cream | Table icon actions, bell, close |

Disabled: opacity 0.55, `cursor: not-allowed`. Pending: spinner replaces icon and text stays visible ("Saving…"). Focus-visible: `box-shadow: var(--shadow-focus)`.

**Form controls** (`.field`, `.label`, `.input`, `.select`, `.textarea`, `.checkbox`, `.form-error`)

- White background, 1 px hairline border, 12 px radius, min-height 42 px, padding 10 px 14 px, font 15 px, ink text; placeholder `--color-ink-subtle`.
- Hover border `--color-faint-gray`; focus border cobalt + `--shadow-focus`; error border danger + message with `role="alert"`/`aria-describedby`.
- Checkbox/switch for `autoRenew`: native checkbox styled with `accent-color: var(--color-electric-cobalt)` plus label text ("Auto-renews").
- Form layout: modal forms use a 2-column grid (gap 16 px) collapsing to one column; `notes` spans both columns. Required fields marked with `*` in the label and `required`/`aria-required`.

**Cards** (`.card`): white or ivory, 1 px hairline, 16 px radius, `--shadow-subtle`, padding 24 px. `.metric-card`: gradient `linear-gradient(180deg, #fbfaf7 0%, #ffffff 100%)`, eyebrow label (13 px uppercase tracked ink-muted), 40 px semibold metric (cobalt, violet or ink), helper line (13–14 px ink-muted).

**Badges** (`.badge`): pill (radius 100 px), 4 px 10 px padding, font 12–13 px / 600, `white-space: nowrap`, with a 6 px status dot or leading icon.
- `--success` (success-soft / success), `--warning` (warning-soft / warning), `--danger` (danger-soft / danger), `--neutral` (canvas-cream / ink-muted, hairline border), `--brand` (lavender-mist / cobalt).
- Subscription status: `active` → success ("Active"), `paused` → warning ("Paused"), `cancelled` → neutral ("Cancelled").
- Budget status: `ok` → success ("On track"), `warning` → warning ("Near limit"), `exceeded` → danger ("Over budget").

**Tables** (`.table-card` > `.table`): white card, no outer border on the table itself; header row 12 px uppercase ink-muted with 12 px 16 px padding; rows 15 px ink with 1 px hairline divider; row hover `--color-canvas-cream`; monthly cost cell semibold ink; actions right-aligned. At ≤ 760 px rows become stacked cards using `data-label` cells (header row visually hidden, each cell is a flex row: label left, value right; the name row becomes a card title).

**Modal / ConfirmDialog** (`<dialog class="modal">`): white, radius 24 px, padding 28 px (24 px mobile), max-width 560 px (forms) / 420 px (confirm), `::backdrop` overlay `--color-overlay`. Header: title 24 px/600 + close icon button; body; footer with right-aligned ghost (Cancel) + primary (Save) or danger-outline (Delete). On ≤ 560 px the dialog is nearly full-width with 16 px margins. Native dialog provides focus trapping and Escape; close button and backdrop click also close (unless pending).

**Top navigation bar** (`.navbar`): white, 1 px bottom hairline, sticky top, height 68 px. Left: brand mark (28 px rounded-cobalt square with white glyph) + "Duely" wordmark (20 px / 700, ink, tight tracking). Center-left: nav links 14 px / 500 with icons, 8 px 14 px padding, 48 px radius; active = lavender-mist bg + cobalt text; hover = canvas-cream bg. Right: `NotificationBell`, user menu (32 px circular lavender avatar with initials in cobalt + name on desktop; dropdown with Settings and Log out). Mobile (≤ 900 px): links collapse into a hamburger-toggled panel below the bar (white card-like sheet with the same pill links + Settings/Log out).

**Tabs / filter bar**: horizontal row of pill filters; active pill lavender-mist + cobalt text; inactive transparent ink-muted; no underlines. Filter bar on Subscriptions: search input (with search icon), category select, status select, sort select, and a "Clear" text button when filters are active.

**Progress bar** (`.progress`): track 8 px height, 100 px radius, `#f1efeb`; fill colored by status (`--color-forest`, `--color-warning-solid`, `--color-danger-solid`), width `min(percentUsed, 100)%`, smooth width transition; `role="progressbar"` with `aria-valuenow/min/max` and accessible label.

**Toasts** (`.toast-region` fixed bottom-right, bottom-center on mobile; `aria-live="polite"`): white card, 16 px radius, hairline, `--shadow-lg`, 1 px accent stripe or leading status icon (success forest / error danger), message 14–15 px, close icon button; slide-in animation; auto-dismiss 4.5 s.

**Empty states** (`.empty-state`): centered in a card, 60 px circular lavender-mist icon container with cobalt icon, title 20 px/600, description 15 px ink-muted max-width 420 px, actions (primary + ghost). Used for no subscriptions (dashboard + subscriptions), no chart data, no notifications, no budgets.

**Loading:** skeleton blocks (`.skeleton`, ivory shimmer) for metric cards, chart and table rows; inline `Spinner` in buttons; full-page loader during auth bootstrap. Error states: `.error-panel` card with danger icon, message and Retry button.

**Pagination:** ghost Previous/Next buttons + "Page X of Y" + "N subscriptions" text; hidden when totalPages ≤ 1.

### 12.6 Page designs

**Auth pages (Login / Register) — `AuthLayout`**
- Desktop: two columns, full viewport. Left (~52%) brand panel with cream → powder blue → lavender gradient and soft cobalt glow lower-right: brand mark + "Duely", headline "Know your burn. Before it renews." (57 px/600, tight leading), supporting paragraph, three feature bullets with forest check circles (Monthly-normalized spend, Renewal alerts, Budget guardrails). Right: canvas cream, centered form column max-width 400 px: title 40 px/600 ("Welcome back" / "Create your account"), subtitle, form fields, primary cobalt submit (full width), switch link ("New to Duely? Create an account" / "Already have an account? Sign in").
- Form details: Login — email, password. Register — name, email, password (min 8 chars hint). Inline client validation, server errors mapped to fields, pending button state.
- Mobile (≤ 900 px): brand panel collapses into a compact header strip (logo + name) above the form; page scrolls naturally.

**App shell — `AppLayout`**
- Sticky white navbar (12.5) + `<main class="page">` max-width 1200 px with 28–32 px top/bottom padding.

**Dashboard (`/dashboard`)**
- `PageHeader`: "Dashboard" + subtitle with today's date ("Saturday, 19 December 2026") and right-aligned actions: ghost "Import CSV" + primary "Add subscription".
- Empty account (activeCount = 0 and no subscriptions returned by `GET /subscriptions?limit=1` check or monthlyTotal 0 and activeCount 0 — use summary.activeCount === 0 && upcoming empty): onboarding hero card with soft cream-to-blue gradient, headline "Start with the tools you already pay for.", copy, primary "Add subscription" + ghost "Import CSV". Still shows zeroed metric cards? No — the onboarding card replaces the grid.
- Metric row (4 cards): **Monthly spend** (cobalt number), **Yearly projection** (violet number), **Active subscriptions** (ink), **Renewing in 30 days** (ink, count from upcoming list).
- Row 2 (2 columns, 1.4fr / 1fr): **Spend by category** card with donut + legend list (category dot, name, amount, share) or inline empty message; **Upcoming renewals** card listing the next renewals (date badge, name + category, cost/monthly equivalent, "in N days / today / tomorrow" tag), scrollable if > 6, with "View all" link to `/subscriptions?sort=nextRenewalDate`.
- Row 3: **Budgets at a glance** card: up to 4 budgets sorted by percentUsed descending using `BudgetProgress`, plus "Manage budgets" link; if no budgets, a compact prompt with "Set a budget" ghost button.

**Subscriptions (`/subscriptions`)**
- `PageHeader`: "Subscriptions", count subtitle, primary "Add subscription".
- Filter bar inside the table card: search, category, status, sort selects; "Clear" link when active.
- Table columns: Name (name + vendor/owner meta), Category (pill tag), Cost (per cycle, e.g. "₹4,200 / mo"), Monthly (emphasized), Next renewal (date-only formatted + days tag for near dates), Status badge, Actions (edit, delete icon buttons with aria-labels).
- Footer: Pagination + total count.
- Modals: Add/Edit (`SubscriptionForm`, 560 px) and Delete (`ConfirmDialog`, 420 px). Successful mutations show a toast and refresh the list; deleting the last row of a page > 1 moves to the previous page.
- States: loading skeleton rows; empty account (`EmptyState` with Add + Import actions); empty filtered result ("No subscriptions match your filters" + Clear filters); error panel with Retry.
- `?new=1` opens the add modal on mount and then removes the query parameter.

**Budgets (`/budgets`)**
- `PageHeader`: "Budgets" + subtitle "Monthly limits per category. Status updates automatically from active subscriptions." + primary "Set budget".
- Grid of 8 category cards (2 columns desktop, 1 mobile) in canonical category order: for each, category icon-dot, category name, active spend ("₹5,400 / mo across 3 tools"), then either `BudgetProgress` (limit, percent, status badge, bar) with ghost "Edit" + icon remove button, or "No budget set" + ghost "Set budget" button.
- Modal to set/edit: category select (disabled when editing) + monthly limit input with currency prefix; validation > 0. Remove uses ConfirmDialog.
- Spending totals shown are from `GET /analytics/by-category`; budget details from `GET /budgets`.

**Import / Export (`/import-export`)**
- `PageHeader`: "Import & Export" + subtitle.
- Two cards side by side (stack on mobile):
  - **Import CSV:** dropzone-style file picker (click/drag, keyboard accessible label), helper text "UTF-8 CSV · up to 1 MB · up to 500 rows", "Download template" link, primary "Import" button (disabled until a file is selected; shows "Importing…"). After upload: **Import report** panel with three stats (Total rows / Imported / Failed), success note or warning note, and a failed-rows table (Row, Errors joined). Link "View subscriptions" after import.
  - **Export CSV:** description of exported columns, ghost "Download CSV" button with download icon; client fetches blob and triggers download; error toast on failure.
- Template: `public/duely-import-template.csv` with canonical header and two example rows (one quarterly, one yearly).

**Settings (`/settings`)**
- `PageHeader`: "Settings".
- Card "Profile": email (read-only, with lock/mail icon), name, display currency select (INR ₹ / USD $ / EUR €) with helper "Used for display only — amounts are not converted.", alert window number input (1–60 days) with helper "Renewal alerts appear in the bell when a tool renews within this many days." Primary "Save changes" button, disabled until dirty; success toast; field errors inline.

**Notifications panel (`NotificationBell`)**
- 40 px circular ghost bell button with unread badge (cobalt, white text, max "9+"); `aria-label` includes unread count; `aria-expanded`.
- Dropdown panel (360 px wide, right-aligned; fixed sheet on mobile): header "Notifications" + "Mark all read" text button; list of up to 50 items — unread items have a cobalt dot + bold-ish message and a small "Mark read" text button; read items are muted; meta line shows due date ("Due 22 Dec 2026"). Empty: "You're all caught up." Footer note: "Alerts refresh daily and whenever you open Duely."
- Closes on outside click, Escape, or route change.

**Not found (`*`)** — centered card: 404 eyebrow, "This page doesn't exist.", ghost "Back to dashboard".

### 12.7 Responsive behaviour

- Breakpoints: 1024 px (tighten grids), 900 px (mobile nav; auth stacks), 760 px (table → cards; dashboard single column), 560 px (modals full-width margins; metric grid 2 → 1 or 2 compact; action buttons wrap).
- Metric cards: 4 columns ≥ 1024 px, 2 columns 560–1023 px, 1 column < 560 px (or 2 compact if space allows).
- Page header actions wrap below the title on small screens.
- No horizontal overflow at 360 px width; tables transform into cards; dropdowns stay inside the viewport.
- Touch targets ≥ 40 px.

### 12.8 Accessibility

- Landmarks: `<header>` navbar, `<nav aria-label="Primary">`, `<main>`, dialogs labelled by title (`aria-labelledby`).
- All inputs have associated `<label>`; errors use `aria-invalid` + `aria-describedby`; required fields marked.
- Icon-only buttons have `aria-label` (e.g. "Edit GitHub Team", "Delete GitHub Team", "Close dialog").
- Focus-visible ring (`--shadow-focus`, 2 px offset) on all interactive elements; skip-to-content link.
- Menus/dropdowns use `aria-expanded`, `aria-haspopup`, Escape to close, focus return; native `<dialog>` handles modal focus.
- Toasts and import results use `aria-live="polite"`; loading regions use `aria-busy`.
- Charts: `accessibilityLayer` enabled; legend list provides text equivalents for every slice; tooltip values formatted in the account currency.
- Text contrast: ink `#121722` on cream/white (~17:1), ink-muted `#5f6672` (≥ 5:1), cobalt `#0068f9` on white for large text/icons (~5.0:1; buttons use white text on cobalt, ~5.0:1 — acceptable for 15 px medium text; hover deep cobalt ~7.8:1). Warning `#8a5a00`, danger `#b42318`, success `#046645` text on their soft backgrounds exceed 5:1.
- Motion respects `prefers-reduced-motion` (disable shimmer/slide transitions).

### 12.9 Do's and don'ts

**Do**
- Use `#faf9f7` as the page background; never pure white for the canvas.
- Use 16 px radius on cards, 48 px pill radius on buttons/active nav, 1 px `#efefef` borders.
- Make cobalt `#0068f9` the only filled action color; pair primary with ghost buttons.
- Keepdisplay headlines tight (≤ 1.15 line-height) and body copy relaxed (1.5–1.56).
- Use white cards + hairline + subtle shadow on the cream canvas; let numbers and whitespace carry hierarchy.
- Use semantic status tokens with text labels and icons/dots.

**Don't**
- Don't use `#ffffff` as the page background or add heavy/dark drop shadows or glows to cards.
- Don't use violet `#6736eb` or forest `#046645` for primary CTAs.
- Don't add a second chromatic filled button color (destructive actions use the danger outline style).
- Don't scatter hard-coded hex values in components — use tokens from `tokens.css` (chart colors reference `var(--chart-N)`).
- Don't use flat 4–6 px radii, > 1 px borders, or gradients on data cards.
- Don't rely on color alone for status; always include a label.
- Don't use local-time date parsing on `YYYY-MM-DD` strings.

### 12.10 CSS custom properties (implemented in `client/src/styles/tokens.css`)

```css
:root {
  /* Core colors */
  --color-canvas-cream: #faf9f7;
  --color-surface-ivory: #fbfaf7;
  --color-pure-white: #ffffff;
  --color-lavender-mist: #f4f0ff;
  --color-powder-blue: #d6e4f1;
  --color-ink-charcoal: #121722;
  --color-deep-ink: #1d1d1d;
  --color-mid-graphite: #2d2d2d;
  --color-slate-gray: #777c86;
  --color-steel-gray: #a5a5a5;
  --color-hairline: #efefef;
  --color-faint-gray: #cccccc;
  --color-electric-cobalt: #0068f9;
  --color-deep-cobalt: #024bb1;
  --color-cerulean: #0074dd;
  --color-vivid-violet: #6736eb;
  --color-forest: #046645;

  /* Accessible text + semantic states */
  --color-ink-muted: #5f6672;
  --color-ink-subtle: #858b96;
  --color-success: #046645;
  --color-success-soft: #e7f4ee;
  --color-warning: #8a5a00;
  --color-warning-soft: #fff4d9;
  --color-warning-solid: #d99a00;
  --color-danger: #b42318;
  --color-danger-soft: #fdecea;
  --color-danger-solid: #d92d20;
  --color-info-soft: #eaf3ff;
  --color-overlay: rgba(18, 23, 34, 0.45);

  /* Chart palette (category order: Cloud, Dev Tools, Design, Communication, Marketing, Analytics, Security, Other) */
  --chart-1: #0068f9;
  --chart-2: #6736eb;
  --chart-3: #0e8a8a;
  --chart-4: #c47a06;
  --chart-5: #c2416b;
  --chart-6: #046645;
  --chart-7: #0074dd;
  --chart-8: #64748b;

  /* Typography */
  --font-sans: 'Inter Variable', 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  --text-caption: 13px;   --leading-caption: 1.5;    --tracking-caption: 0.077px;
  --text-label: 14px;
  --text-body: 16px;      --leading-body: 1.56;
  --text-subheading: 18px; --leading-subheading: 1.5;
  --text-heading-sm: 20px; --leading-heading-sm: 1.38;
  --text-heading: 24px;   --leading-heading: 1.33;
  --text-heading-lg: 40px; --leading-heading-lg: 1.25;
  --text-heading-xl: 48px; --leading-heading-xl: 1.2;
  --text-display: 57px;   --leading-display: 1.09;
  --text-display-lg: 84px; --leading-display-lg: 1.06;
  --font-weight-regular: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;
  --font-weight-bold: 700;

  /* Spacing */
  --spacing-unit: 8px;
  --spacing-8: 8px;   --spacing-16: 16px; --spacing-24: 24px;
  --spacing-32: 32px; --spacing-40: 40px; --spacing-48: 48px;
  --spacing-64: 64px; --spacing-80: 80px; --spacing-88: 88px;

  /* Layout */
  --page-max-width: 1200px;
  --section-gap: 80px;
  --card-padding: 24px;
  --element-gap: 8px;

  /* Radii */
  --radius-sm: 8px;
  --radius-input: 12px;
  --radius-cards: 16px;
  --radius-modal: 24px;
  --radius-buttons: 48px;
  --radius-navitems: 48px;
  --radius-icons: 60px;
  --radius-pills: 100px;

  /* Shadows */
  --shadow-subtle: rgba(0, 0, 0, 0.07) 0 1px 1px 0, rgba(0, 0, 0, 0.04) 0 -1px 1px 0 inset, rgba(0, 0, 0, 0.14) 0 0 0 0.5px inset;
  --shadow-lg: rgba(0, 0, 0, 0.04) 0 20px 20px -8px;
  --shadow-focus: 0 0 0 3px rgba(0, 104, 249, 0.30);

  /* Motion */
  --transition-fast: 150ms ease;
}
```
