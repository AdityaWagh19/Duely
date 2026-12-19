# Duely

**Every subscription, finally in one place.**

Duely is a subscription spend tracker built on the MERN stack. Small teams and freelancers pay for tools across many billing cycles and inboxes, which makes the real monthly cost hard to see. Duely finds subscriptions from billing receipts and bank statements, normalizes every plan to a monthly cost, warns before renewals land, and tracks budgets per category.

Built for the Frigga Cloud Software Developer Intern assessment.

## Demo

https://github.com/user-attachments/assets/c6c6d2f3-355b-4ca3-9765-df6c68ab3541

The 107 second walkthrough covers signup, receipt and sample discovery, review, budgets, renewal alerts, dashboard and CSV export. Captions are burned in at the bottom centre and provided as a sidecar file at [`docs/demo/duely-demo.srt`](docs/demo/duely-demo.srt). The source recording is kept in [`docs/demo/duely-demo.mp4`](docs/demo/duely-demo.mp4).

## What it does

- **Find subscriptions without typing them in.** Connect Gmail with read-only access, upload or paste a receipt email, or upload a bank statement CSV. Duely extracts the service, amount, billing cycle and next renewal date.
- **Review before saving.** Every discovery result lands in a review list with editable fields, confidence labels, currency hints and duplicate detection against subscriptions you already track.
- **Popular tools shortcut.** 90+ services (OpenAI, Anthropic, Google Workspace, Microsoft 365, GitHub, Figma, Slack, Notion, AWS, Vercel, HubSpot, Netflix, Spotify and more) are recognised automatically. Pick one to scan a sample receipt, scan matching Gmail receipts, or open a prefilled manual form.
- **One monthly number.** Monthly, quarterly and yearly plans are normalized to a monthly equivalent for the dashboard, category chart, budgets and yearly projection.
- **Renewal engine and alerts.** Past auto-renewing dates roll forward by cycle, past non-renewing subscriptions are cancelled, and in-app notifications appear inside each user's alert window. A protected cron endpoint is available for external schedulers.
- **Budgets per category.** Live status (On track, Near limit, Over budget) is computed from active subscriptions only.
- **CSV import and export.** Partial imports report exact failed rows with 1-based row numbers (header included). Exports include a UTF-8 BOM, canonical columns, RFC 4180 quoting, and formula-injection protection.
- **Responsive, accessible UI.** Native `<dialog>` modals, keyboard-friendly controls, labelled progress bars, and layouts verified from 360 px mobile to 1440 px desktop.

## Screenshots

| Homepage | Dashboard |
| --- | --- |
| ![Homepage](docs/screenshots/home.png) | ![Dashboard](docs/screenshots/dashboard.png) |

| Connectors and discovery flow | Review before saving |
| --- | --- |
| ![Connectors](docs/screenshots/connections.png) | ![Discovery review](docs/screenshots/connections-review.png) |

| Budgets | Mobile dashboard |
| --- | --- |
| ![Budgets](docs/screenshots/budgets.png) | ![Mobile dashboard](docs/screenshots/mobile-dashboard.png) |

More screenshots live in [`docs/screenshots`](docs/screenshots): login, register, subscriptions, settings, notifications, statement scan, CSV import/export, connector modal, 404 and mobile views. The full walkthrough demo is embedded at the top of this README.

## How discovery works

Duely never asks for the password of a tool you track, and it does not connect to your bank. It only reads billing records you choose to provide.

1. **Pick a source.**
   - **Gmail inbox (optional, read-only OAuth):** Duely searches billing terms such as receipt, invoice, renewal, subscription and billing from the last 18 months, then parses matching messages. Only extracted subscription details are kept; message bodies are never stored. Refresh tokens are encrypted at rest with AES-256-GCM.
   - **Receipt email:** upload an exported `.eml` file or paste the email text. The parser matches 90+ known services (or infers a merchant from the sender/subject), reads the amount, billing cycle and renewal date, and ignores one-off marketing mail.
   - **Bank statement CSV:** upload transactions with date, description and amount (or debit/credit) columns. Duely groups repeating amounts with regular monthly, quarterly or yearly intervals, skips irregular bills such as groceries and utilities, and rolls the next renewal forward to an upcoming date.
2. **Duely extracts the details.** The service name, plan, amount, billing cycle, suggested category and next renewal date are prepared as a candidate subscription. Source files and pasted text are parsed in memory and never stored.
3. **You review and approve.** Candidates appear in a shared review list. Edit values inline, see duplicates left unselected automatically, and add only what you approve.

**Why Gmail did not find subscriptions automatically in the local demo:** live inbox scanning is an OAuth integration that needs Google Cloud credentials. Without them, the Gmail source card is not shown and the app works through receipt upload, bank statement scanning, the popular tools sample/manual flow and CSV import. See [Enable Gmail sync](#enable-gmail-sync-optional) to activate it. Outlook and other providers are future additions.

## Tech stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 18, Vite 6, React Router 6, Axios, Recharts (lazy loaded), hand-written CSS with design tokens, Plus Jakarta Sans via Fontsource |
| Backend | Node.js 20+, Express 4, Mongoose 8, Zod validation, JWT (HS256), bcryptjs, helmet, CORS, express-rate-limit, multer, csv-parse / csv-stringify, node-cron, mailparser |
| Database | MongoDB (MongoDB Atlas in production, `mongodb-memory-server` in tests) |
| Testing | Jest, Supertest, mongodb-memory-server, Vitest, Playwright (browser QA and demo recording) |
| Deployment | Vercel single project (static React SPA + Express serverless API) |

## Architecture

```mermaid
flowchart LR
  User([Browser]) --> SPA[React SPA<br/>Vite build on Vercel]
  SPA -->|JSON and CSV over /api/v1| API[Express API<br/>Vercel Function or Node process]
  API --> DB[(MongoDB Atlas)]
  API -->|read-only OAuth scan| Gmail[Gmail API]
  Cron[Optional Vercel Cron] -->|CRON_SECRET| API
```

- **Client:** React SPA with route guards, auth and toast contexts, API modules, discovery review UI, and a public marketing homepage.
- **Server:** `server/src/app.js` builds the Express app without listening; `server/src/server.js` starts it locally with cron and graceful shutdown; `api/index.js` connects to MongoDB with a cached promise and delegates to the same Express app on Vercel.
- **Data:** users, subscriptions, budgets, notifications and Gmail connections in MongoDB. Subscription costs are stored per billing cycle and normalized on read; monthly cost is never stored stale.
- **Renewal consistency:** `ensureFreshForUser` lazily sweeps each user at most once per UTC day before reads, forces a sweep after subscription or alert-window changes, and a UTC cron job (or the secret-protected `/api/v1/internal/cron/renewals` endpoint) runs the same idempotent engine.
- **Security:** per-user data scoping on every query, strict Zod schemas, auth and authenticated API rate limits, generic error envelopes, encrypted OAuth tokens, and no secrets in the repository.

Detailed design reference: [`docs/DESIGN.md`](docs/DESIGN.md).

## Project structure

```text
Duely/
├── README.md
├── vercel.json                # Vercel build, API rewrite, SPA fallback, daily cron
├── api/index.js               # Vercel serverless entry (cached DB connect + Express app)
├── docs/
│   ├── DESIGN.md              # Technical design and UI design system
│   ├── CODE0_USAGE.md         # Verified Code0 activity record
│   ├── demo/                  # Demo video and subtitles
│   └── screenshots/           # Product screenshots
├── client/
│   ├── public/                # Favicon, brand logos, CSV sample and import template
│   └── src/                   # React app, styles, API modules, tests
└── server/
    ├── .env.example
    └── src/                   # Express app, routes, services, models, tests, seed script
```

Only application code, tests, setup files and user-facing documentation live in the repository.

## Getting started

### Prerequisites

- Node.js 20 or newer (developed on Node 22.7)
- npm 10 or newer
- A MongoDB connection string (MongoDB Atlas free cluster or a local MongoDB instance)
- Optional: Google Cloud OAuth credentials for live Gmail scanning

### 1. Start the API

```bash
cd server
npm install
cp .env.example .env
```

Fill in `MONGODB_URI` and a long random `JWT_SECRET` in `server/.env`. Then:

```bash
npm run seed   # creates the demo account and sample subscriptions
npm run dev    # API on http://localhost:5000/api/v1
```

On Windows PowerShell, `Copy-Item .env.example .env` works instead of `cp`.

### 2. Start the client

```bash
cd client
npm install
cp .env.example .env
npm run dev    # app on http://localhost:5173
```

`client/.env` should contain `VITE_API_URL=http://localhost:5000/api/v1` for local development.

### 3. Try it

Open `http://localhost:5173`. You can create a new account or use the seeded demo account:

- Email: `demo@duely.app`
- Password: `DemoPass123!`

The login page also has a **Try the live demo** button that opens the demo workspace in one click. Running `npm run seed` again resets the demo account to 11 subscriptions, 3 budgets and 3 renewal notifications.

## Environment variables

**Server (`server/.env`)**

| Variable | Required | Notes |
| --- | --- | --- |
| `NODE_ENV` | No | `development`, `production` or `test` |
| `PORT` | No | Defaults to `5000` |
| `MONGODB_URI` | Yes | Atlas or local MongoDB connection string, database `duely` |
| `JWT_SECRET` | Yes | At least 16 characters in production |
| `JWT_EXPIRES_IN` | No | Defaults to `7d` |
| `CLIENT_ORIGIN` | No | Comma-separated allowed origins; defaults to `http://localhost:5173` |
| `CRON_SCHEDULE` | No | UTC cron expression, defaults to `0 6 * * *` |
| `CRON_ENABLED` | No | Defaults to `true` locally and `false` on Vercel |
| `CRON_SECRET` | No | Enables `/api/v1/internal/cron/renewals` when set |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | No | Enable live Gmail sync; all three are required together |
| `TOKEN_ENCRYPTION_KEY` | Production with Gmail | Encrypts Gmail refresh tokens. Must be at least 16 characters in production when Gmail is enabled; falls back to a key derived from `JWT_SECRET` in development and test |
| `SEED_DEMO_EMAIL`, `SEED_DEMO_PASSWORD`, `SEED_DEMO_NAME` | No | Override seed script defaults |

**Client (`client/.env`)**

| Variable | Notes |
| --- | --- |
| `VITE_API_URL` | `http://localhost:5000/api/v1` locally, `/api/v1` on Vercel |

## Enable Gmail sync (optional)

Gmail OAuth is implemented end to end in the backend and UI. It stays inactive until a Google Cloud OAuth client is added to the environment, so the local demo never exposes a non-working button and shows no setup instructions to end users.

1. In Google Cloud Console, create or select a project and enable the **Gmail API**.
2. Configure the **OAuth consent screen**. External user type is fine for testing: add your Google account under **Test users** and include the `https://www.googleapis.com/auth/gmail.readonly` scope, alongside the basic `openid` and `email` scopes used for sign-in. While the app is in Testing mode, Google expires refresh tokens after 7 days. Publish the app or use an Internal Workspace app for long-lived connections.
3. Create an **OAuth client ID** of type **Web application** and add authorized redirect URIs:
   - Local: `http://localhost:5000/api/v1/connections/gmail/callback`
   - Production: `https://<your-vercel-domain>/api/v1/connections/gmail/callback`
4. Generate a dedicated token encryption key:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

5. Add these values to `server/.env` (or the Vercel project environment variables):

```bash
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=http://localhost:5000/api/v1/connections/gmail/callback
TOKEN_ENCRYPTION_KEY=...
```

All three Google values must be present together, and `TOKEN_ENCRYPTION_KEY` must be at least 16 characters when Gmail is enabled in production. The API reports missing or partial configuration at startup instead of failing later during a connection attempt.

6. Restart the API. Under **Connectors**, in **Sources**, a **Gmail inbox** card appears with a **Connect Gmail** button. After read-only consent, Duely scans billing messages from the last 18 months and puts extracted subscriptions into the review list. **Scan inbox** re-runs the search, and **Disconnect** revokes the token and deletes the stored connection.

The redirect flow uses a signed, 10-minute state token tied to the signed-in user and bound to the initiating browser by an HttpOnly, SameSite=Lax cookie that is checked in constant time and cleared after the callback. This prevents another site from starting a connection for the wrong account. Access is limited to `gmail.readonly`; the refresh token is encrypted with AES-256-GCM, and message bodies are processed in memory and never saved. Automated tests cover URL generation, state signing, browser-cookie binding, token exchange, encrypted token storage with fallback and dedicated keys, scanning, service-targeted queries, transient upstream failures, reconnect handling and disconnect.

## API overview

Base URL: `/api/v1`. All authenticated responses use `{ success: true, data, meta? }` or `{ success: false, error: { code, message, details? } }`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness check |
| `POST` | `/auth/register`, `/auth/login` | Create account and session / sign in |
| `GET`, `PATCH` | `/auth/me` | Current user profile, display currency and alert window |
| `GET`, `POST` | `/subscriptions` | List with search, filters, sort, pagination / create |
| `GET`, `PATCH`, `DELETE` | `/subscriptions/:id` | Read, update or remove one subscription |
| `GET` | `/analytics/summary`, `/analytics/by-category`, `/analytics/upcoming` | Dashboard aggregates and renewal window |
| `GET` | `/budgets` | Budgets with live status |
| `PUT`, `DELETE` | `/budgets/:category` | Upsert or remove a category budget |
| `GET` | `/notifications` | Latest notifications and unread count |
| `PATCH`, `POST` | `/notifications/:id/read`, `/notifications/read-all` | Mark one or all read |
| `POST`, `GET` | `/import/csv`, `/export/csv` | CSV import with partial report / export download |
| `GET` | `/connections` | Gmail connection status and availability |
| `GET` | `/connections/catalog` | Recognised services |
| `GET` | `/connections/gmail/connect` | Start Google OAuth |
| `GET` | `/connections/gmail/callback` | OAuth callback |
| `POST`, `DELETE` | `/connections/gmail/scan`, `/connections/gmail` | Scan receipts / disconnect |
| `POST` | `/discover/receipts`, `/discover/statement` | Extract candidates from a receipt or statement |
| `GET`, `POST` | `/internal/cron/renewals` | Secret-protected renewal sweep |

## Testing and verification

```bash
# Server: 308 tests across 19 suites
cd server
npm test
npm run test:coverage

# Client: 66 tests across 6 files, then production build
cd client
npm test
npm run build
```

- **Server tests** cover auth and security, subscription CRUD and scoping, analytics, budgets, renewal rolling and notifications, CSV import/export, Gmail OAuth with mocked Google APIs, receipt parsing, bank statement recurrence detection and the Vercel handler. Coverage is above the 70% target for services, middleware and utils (see `npm run test:coverage` for the current table).
- **Client tests** cover formatting, error normalisation, subscription/profile helpers, CSV helpers and discovery helpers.
- **Browser QA** ran 78 Playwright checks against the running app and database: route guards, login and registration validation, seeded dashboard values, notifications, subscription CRUD and filters, budgets, CSV partial import and export, settings and currency switching, the full signup to tracking discovery flow including duplicate handling, API-level isolation, homepage previews and responsive layouts at 390 px and 360 px with no horizontal overflow or unexpected console errors.
- **Demo recording** is generated by Playwright from a fresh signup through discovery, budgets, alerts, dashboard and CSV export, with burned-in captions at the bottom centre, a sidecar `.srt`, visible cursor, and a royalty-free music bed.

Known limitations are documented below and in the app's error and validation behaviour.

## Deploy to Vercel

The repository is ready for a single Vercel project with a static React SPA and a serverless Express API.

1. Import the repository into Vercel. `vercel.json` sets the install and build commands, outputs `client/dist`, rewrites `/api/*` to `api/index.js`, falls back to `index.html` for SPA routes, and adds the daily cron entry.
2. Add environment variables in Vercel: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_ORIGIN=https://<project>.vercel.app`, `CRON_ENABLED=false`, optional `CRON_SECRET`, and optional Gmail variables with the production redirect URI. When Gmail is enabled in production, also set `TOKEN_ENCRYPTION_KEY`.
3. Set `VITE_API_URL=/api/v1` for the client build (or in the project environment).
4. Configure MongoDB Atlas network access for Vercel and run `npm run seed` locally against Atlas if you want the demo account populated.

On serverless, lazy renewal refresh remains the primary mechanism; the optional cron endpoint runs the same idempotent sweep when `CRON_SECRET` is configured.

## Known limitations

- One display currency per account (INR, USD, EUR); amounts are not converted.
- In-app notifications only; no email or push delivery.
- Single-user accounts; no team workspaces, roles or sharing.
- JWT is stored in browser `localStorage`.
- Alert and renewal date boundaries use UTC.
- On serverless, rate-limit counters and lazy-refresh throttles are per warm instance. This is acceptable for the MVP because the renewal engine is idempotent.
- Gmail sync requires your own Google Cloud OAuth credentials; Outlook and other mailbox providers are future additions. The local demo runs without Google credentials, so live Gmail consent was not exercised there; the flow is covered by automated tests with mocked Google endpoints.
- Receipt uploads accept `.eml` and `.txt` files or pasted text; PDF invoices and image receipts are not parsed yet.
- No password reset or email verification yet.
- Monthly spend is computed on read; no caching layer.
- CSV export prefixes text cells that start with formula characters with an apostrophe.
- Sample receipts in the sample flow are clearly labelled and synthetic.

## AI development experience and Code0

Code0 (the `frigga.code0` VS Code extension) was used at defined checkpoints, with every suggestion independently inspected, tested and corrected by the developer. The verified record lives in [`docs/CODE0_USAGE.md`](docs/CODE0_USAGE.md).

- **C1: Auth flow walkthrough and backend security review.** Code0 explained how protected subscription routes authenticate, authorize and scope requests per user, and reported three real findings: missing rate limiting on subscription routes, unrestricted JWT algorithm verification, and deep pagination. All three were verified and fixed with regression tests (per-user API limiter, HS256-only verification, page cap of 1000).
- **C2: Analytics pipeline review.** Code0 reviewed the MongoDB aggregation pipelines for summary and category spend and the upcoming-renewal window, and produced a mixed-cycle fixture. The developer independently hand-calculated the expected values and added regression tests for the fixture, inactive accounts, string versus ObjectId user ids and maximum costs.
- **C3 to C5: Combined component, testing and final review.** In one additional Code0 session, Code0 performed a read-only advisory review of the dashboard components, connectors flow, discovery review, receipt and statement parsers, Gmail OAuth service, tests and service boundaries. It reported four moderate findings and three minor findings in its summary, plus additional test and documentation suggestions, and confirmed JWT algorithm pinning, rate limiting, pagination caps, renewal idempotency and signed OAuth state as sound. Every finding was verified independently:
  - Confirmed and fixed: receipt amount scoring for "Total incl. tax" lines, the small progress-bar visual and `aria-valuenow` rounding mismatch, silent failure when refreshing tracked services, missing retry feedback in the review queue, and a missing direct connect action in the add-service dialog.
  - Hardened after independent OAuth review: Gmail connect state is now bound to the initiating browser with an HttpOnly cookie, closing an account-linking CSRF gap; production Gmail configuration now requires a dedicated `TOKEN_ENCRYPTION_KEY`.
  - Added regression coverage for receipt totals, multi-year renewal rollover, statement merchant fallbacks, newest-cluster selection, OAuth callback cookie binding, transient token-endpoint failures, dedicated token keys, environment validation, duplicate matching edge cases, the 12-character receipt input boundary and client payload defaults.
  - Declined with rationale: forcing Gmail reconnect on transient network failures (only expired authorization or decryption failures should require re-consent) and tightening duplicate matching with vendor or category (the loose match stays conservative because flagged rows are left unselected for manual review).
  - Confirmed non-issues: the chart share guard and empty state already existed, decorative service logos sit beside visible names, and review toggles were already disabled during submission.

The verified record, including findings accepted and declined, is in [`docs/CODE0_USAGE.md`](docs/CODE0_USAGE.md).

The split of work is disclosed plainly: automated coding assistance handled scaffolding and routine implementation, while Code0 was used for the review activities above and every Code0 suggestion was validated before adoption.

## Credits and attribution

- Brand logos in `client/public/logos` are the property of their respective owners and are used for service identification. Vector marks were sourced from [gilbarbara/logos](https://github.com/gilbarbara/logos) and [Simple Icons](https://simpleicons.org/).
- Demo music: "Getting it Done" by Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under Creative Commons Attribution 4.0.
- Typeface: Plus Jakarta Sans (SIL Open Font License) via Fontsource.
- Font and visual inspiration for the marketing page: the Dock website redesign reference shared for this project.
