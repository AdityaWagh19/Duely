# Duely

**Every subscription, finally in one place.**

Duely is a subscription spend tracker built on the MERN stack. Small teams and freelancers pay for tools across many billing cycles and inboxes, which makes the real monthly cost hard to see. Duely finds subscriptions from billing receipts and bank statements, normalizes every plan to a monthly cost, warns before renewals land, and tracks budgets per category.

Built for the Frigga Cloud Software Developer Intern assessment.

## Demo

**Live app:** https://duely-psi.vercel.app

https://github.com/user-attachments/assets/c6c6d2f3-355b-4ca3-9765-df6c68ab3541

The app is deployed on Vercel with Gmail OAuth, receipt scanning, bank statement scanning and CSV tools enabled. Open the live app and use **Try the live demo** on the login page, or sign in with the demo account in [Try it](#3-try-it).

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

| Budgets | Subscriptions |
| --- | --- |
| ![Budgets](docs/screenshots/budgets.png) | ![Subscriptions](docs/screenshots/subscriptions.png) |

More screenshots live in [`docs/screenshots`](docs/screenshots).

## How discovery works

Duely never asks for the password of a tool you track, and it does not connect to your bank. It only reads billing records you choose to provide.

1. **Pick a source:** Gmail inbox with read-only OAuth, a receipt email (`.eml`, `.txt` or pasted text), or a bank statement CSV.
2. **Duely extracts the details:** service name, plan, amount, billing cycle, suggested category and next renewal date. Files and pasted text are processed in memory and never stored.
3. **You review and approve:** candidates appear in a shared review list where every field can be edited, duplicates are left unselected automatically, and only approved subscriptions are saved.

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
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | No | Enable live Gmail sync; all three are required together |
| `TOKEN_ENCRYPTION_KEY` | Production with Gmail | Encrypts Gmail refresh tokens. Must be at least 16 characters in production when Gmail is enabled |

**Client (`client/.env`)**

| Variable | Notes |
| --- | --- |
| `VITE_API_URL` | `http://localhost:5000/api/v1` locally, `/api/v1` on Vercel |

## Testing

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

- **Server tests** cover auth and security, subscription CRUD and scoping, analytics, budgets, renewal rolling and notifications, CSV import/export, Gmail OAuth with mocked Google APIs, receipt parsing, bank statement recurrence detection and the Vercel handler. Coverage is above the 70% target for services, middleware and utils.
- **Client tests** cover formatting, error normalisation, subscription/profile helpers, CSV helpers and discovery helpers.
- **Browser QA** passed 78 Playwright checks across desktop and mobile layouts, including the full signup to tracking discovery flow, duplicate handling, budgets, notifications, CSV tools and developer-copy absence checks.

## AI development experience and Code0

Code0 (the `frigga.code0` VS Code extension) was used at three defined checkpoints. Every suggestion was independently inspected and tested before adoption.

| Checkpoint | Focus | What Code0 did and found | Verified outcome |
| --- | --- | --- | --- |
| **C1** | Auth flow and backend security review | Explained how protected subscription routes authenticate and scope data per user. Reported 3 real issues: missing rate limiting on subscription routes, unrestricted JWT algorithms, and deep pagination. | All 3 findings reproduced and fixed with regression tests: per-user API limiter (300 requests per 15 minutes), HS256-only JWT verification, and pagination capped at page 1000. |
| **C2** | Analytics pipeline and renewal window review | Reviewed the MongoDB aggregation pipelines for summary and category spend, the upcoming-renewal window, and edge cases; produced a five-subscription mixed-cycle fixture. Found no defects. | Fixture hand-calculated (`2449.99` monthly, `29399.88` yearly) and matched against API output. Regression tests added for inactive accounts, string versus ObjectId user ids, maximum costs and boundary cases. |
| **C3 to C5** | Combined component, testing and final refactoring review | Reviewed dashboard components, connectors flow, receipt and statement parsers, Gmail OAuth service, tests and architecture. Reported 4 moderate and 3 minor findings plus additional test suggestions; confirmed JWT pinning, rate limiting, pagination cap, renewal idempotency and signed OAuth state as sound. | Verified every finding. Fixed receipt total scoring, progress-bar visual/accessible width mismatch, review validation notice and per-row retry, connector Gmail connect action, and tracked-service refresh warning. Independently closed a Gmail OAuth state account-linking CSRF gap with an HttpOnly browser cookie, required a dedicated production `TOKEN_ENCRYPTION_KEY`, added 10 regression tests, and declined unsafe suggestions with rationale. |

Full prompts, findings, verification tables and accepted or declined suggestions are recorded in [`CODE0_USAGE.md`](CODE0_USAGE.md).

### Code0 in action

These screenshots from the Code0 VS Code extension (shown as CodeZero in the UI) show how the review checkpoints looked in practice. Code0 was genuinely useful here: it turned the repository into a navigable map, kept every review option explicit, and made verification faster and more confident.

| Review chat in action | Functions and route map |
| --- | --- |
| ![Code0 chat during analytics review](docs/screenshots/code0-review-chat.png) | ![Code0 functions view mapping 23 server routes](docs/screenshots/code0-functions-map.png) |
| Code0 paused the analytics review to offer clear choices: verify the existing pipelines, refactor for clarity, or enhance the category tie-break. That structure kept the review deliberate and made the C2 checkpoint easy to verify. | The Functions view mapped all 23 server routes through controllers, schemas, middleware and uploads. Tracing the auth and validation chain became instant and made the C1 security walkthrough much easier to follow. |

| Dependency graph | Git history |
| --- | --- |
| ![Code0 dependency graph with 128 nodes and 386 edges](docs/screenshots/code0-dependency-graph.png) | ![Code0 Git Tree with verified review follow-up commits](docs/screenshots/code0-git-history.png) |
| Code0's file graph surfaced 128 nodes and 386 edges across the repository, making module boundaries and coupling visible at a glance. It was a huge help during the final architecture and refactoring review. | The Git Tree kept every verified review fix, documentation update and deployment commit in one clean timeline. Seeing the C3 to C5 follow-up commits beside the full history made the review outcome easy to trust. |

Automated coding assistance handled scaffolding and routine implementation; Code0 was used for the review activities above and every Code0 suggestion was validated before adoption.
