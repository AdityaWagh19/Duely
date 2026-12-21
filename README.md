# Duely

**Every subscription, finally in one place.**

Duely is a subscription spend tracker built on the **MERN stack**. Small teams and freelancers pay for tools across many billing cycles and inboxes, which makes the real monthly cost hard to see. Duely finds subscriptions from billing receipts, Gmail and bank statements, normalizes every plan to a monthly cost, warns before renewals land, and tracks budgets per category.

Built for the Frigga Cloud Software Developer Intern assessment.

**Jump to:** [Demo](#demo) · [What it does](#what-it-does) · [Tech stack](#tech-stack) · [Architecture](#architecture) · [Getting started](#getting-started) · [CodeZero experience](#ai-development-experience-with-codezero)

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

Duely is built on the **MERN stack**: MongoDB, Express, React and Node.js, with hand-written CSS and a lightweight set of supporting tools.

| Layer | Technology | How it is used in Duely |
| --- | --- | --- |
| **M**ongoDB | MongoDB Atlas, Mongoose 8 | Stores users, subscriptions, budgets, notifications and encrypted Gmail connections. Aggregation pipelines power summary and category analytics. |
| **E**xpress | Express 4 | REST API under `/api/v1`, with Zod request validation, JWT auth, rate limiting, Helmet, multer uploads, CSV parsing and discovery services. |
| **R**eact | React 18, Vite 6 | Single-page app with React Router 6, Axios, lazy-loaded Recharts, design-token CSS and Plus Jakarta Sans. |
| **N**ode.js | Node.js 20+ | Server runtime for the Express API and scheduled renewal sweeps. Runs as a long-lived local process or as a Vercel serverless function through `api/index.js`. |
| Testing | Jest, Supertest, mongodb-memory-server, Vitest, Playwright | 308 server tests, 66 client tests and 78 browser checks, plus the Playwright-recorded demo. |
| Deployment | Vercel | One project serves the built React SPA, the Express API function and the optional daily cron. |

Supporting libraries include `bcryptjs`, `jsonwebtoken`, `helmet`, `express-rate-limit`, `multer`, `csv-parse`, `csv-stringify`, `node-cron` and `mailparser`.

## Architecture

Duely is a modular monolith: one React SPA talks to one Express API, and the API owns all business logic and MongoDB access.

```mermaid
flowchart TB
  User([User in browser])

  subgraph Client["React SPA on Vercel"]
    UI["Pages and components"]
    ClientApp["Auth state, API client and discovery UI"]
    UI --> ClientApp
  end

  subgraph Server["Express API on Vercel Function or Node.js"]
    Routes["REST routes /api/v1"]
    Controllers["Controllers and Zod validation"]
    Services["Auth, subscriptions, analytics, budgets, renewal, CSV and discovery services"]
    Routes --> Controllers --> Services
  end

  subgraph Data["Data and external services"]
    Mongo[("MongoDB Atlas")]
    Gmail["Gmail API (read-only OAuth)"]
    Cron["Vercel Cron or node-cron"]
  end

  User --> UI
  ClientApp -->|"JSON, CSV and JWT Bearer"| Routes
  Services --> Mongo
  Services -->|"Receipt parsing and 18-month billing search"| Gmail
  Cron -->|"CRON_SECRET"| Routes
```

- **Frontend (React):** route guards, auth and toast contexts, API modules, dashboard charts, budgets, review queue and a public marketing homepage.
- **API (Express and Node.js):** `server/src/app.js` builds the Express app without listening; `server/src/server.js` runs it locally with cron and graceful shutdown; `api/index.js` reuses the same app on Vercel with a cached MongoDB connection.
- **Database (MongoDB):** subscriptions store cost per billing cycle and normalize to a monthly value on read, so monthly cost is never stored stale.
- **Discovery:** receipt parsing, statement recurrence detection and Gmail OAuth all produce review candidates first. Nothing is saved until the user approves it.
- **Renewal consistency:** `ensureFreshForUser` lazily sweeps each user at most once per UTC day before reads, forces a sweep after subscription or alert-window changes, and shares the same idempotent engine with cron and the secret-protected `/api/v1/internal/cron/renewals` endpoint.
- **Security:** per-user scoping on every query, strict Zod schemas, auth and authenticated API rate limits, generic error envelopes, AES-256-GCM encrypted OAuth tokens, browser-bound OAuth state and no secrets in the repository.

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

Open `http://localhost:5173`, or use the deployed app at https://duely-psi.vercel.app. You can create a new account or use the seeded demo account:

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

## AI development experience with CodeZero

CodeZero (also known as Code0, the `frigga.code0` VS Code extension) is Frigga's AI development companion inside VS Code. Its core features are **cross-repository context indexing, visual system mapping, gated execution planning and built-in Git tools**. Read more in the [CodeZero overview](https://www.frigga.cloud/codezero), [How Code0 works](https://www.frigga.cloud/docs/code0/how-code0-works) and [CodeZero vs Qoder](https://www.frigga.cloud/docs/compare/codezero-vs-qoder).

### What CodeZero provides and how it was used

| Capability | What CodeZero provides | How it was used in Duely |
| --- | --- | --- |
| **Cross-repository code graph** | Locally indexes repositories and links symbols, functions, routes and dependencies into one shared graph. Source files stay on the local machine; only a structural code map is sent to build the graph. | CodeZero's Graph view mapped Duely to **128 nodes and 386 edges** across `api`, `client`, `docs` and `server`, making module boundaries and coupling visible for the architecture review. |
| **Functions and feature mapping** | Traces individual functions or end-to-end features across repositories with exact `file:line` references, from entry points through controllers to storage. | The Functions view traced all **23 server routes** through controllers, schemas, middleware and uploads, making the C1 auth walkthrough and validation-chain review fast and concrete. |
| **Context-aware chat and impact analysis** | Attaches relevant code context to prompts before they reach the AI agent, reducing token waste and showing which downstream modules a change could affect. | The review chat kept `analytics.service.js`, auth routes, OAuth services and discovery tests in context. That produced focused findings for C1 to C5 and clear previews of affected files and modules. |
| **Plans, tasks and gated execution** | Turns complex requests into reviewable plans, tasks and sub-tasks. In gated modes the agent can only write plan files outside the repository (`~/.code0/plans`) until the plan is approved. | **Planned mode** kept the review checkpoints advisory: CodeZero laid out findings, options and verification steps before any repository file changed. |
| **Four execution modes** | **Auto** plans large tasks and executes small ones directly; **Planned** enforces an approval gate before edits; **Normal** asks for diff confirmation before each edit; **Coffee Mode** runs an approved plan hands-free while blocking commits, pushes, branch switches and destructive commands. | Planned mode was used for the review checkpoints, which is why CodeZero returned read-only advisory output with no unapproved edits. The four modes give strong guardrails for both review work and hands-on implementation. |
| **Scoped command permissions** | Grants narrow execution permissions, for example allowing exactly `npm test` without permitting chained shell commands. | Fitted the verification-first workflow: every suggestion was checked with targeted tests and the full suite instead of broad shell access. |
| **Visual Git tree and inline blame** | A commit graph, file history, inline editor blame and AI-assisted commit summaries live directly in the CodeZero panel. | The Git Tree followed every review fix, documentation update and deployment commit from C1 through C5 in one timeline, making the final verification trail easy to inspect. |
| **Team graph sharing** | Adds local checkouts or shares a window's repositories with a Frigga organization so teammates and agents share one architectural graph. | Duely is a single-repository submission, so one local repo was enough here. Multi-repo checkouts and team graph sharing are ready for larger team workflows. |
| **Bring-your-own-agent and OpenRouter** | Works alongside agent CLIs such as Claude Code, Codex and GitHub Copilot, or connects directly to free and paid models through OpenRouter. | The review chat ran with the CodeZero agent and OpenRouter provider on a free model, as shown in the chat screenshot, keeping the whole workflow inside VS Code. |

### Review checkpoints and results

CodeZero was used at three defined checkpoints: C1, C2 and one combined C3 to C5 review session. The table splits the combined findings by checkpoint for readability. Every suggestion was independently inspected and tested before adoption.

| Checkpoint | Focus and CodeZero evidence | What Code0 did and found | Verified outcome |
| --- | --- | --- | --- |
| **C1** | **Auth flow and backend security review.** Used Functions and feature mapping (23 routes) and context-aware chat. | Explained how protected subscription routes authenticate, authorize and scope data per user. Reported 3 real issues: missing rate limiting on subscription routes, unrestricted JWT algorithms, and deep pagination. | All 3 findings reproduced and fixed with regression tests: per-user API limiter (300 requests per 15 minutes), HS256-only JWT verification, and pagination capped at page 1000. |
| **C2** | **Analytics pipeline and renewal-window review.** Used context-aware chat in Planned mode with the OpenRouter free model. | Reviewed the MongoDB aggregation pipelines for summary and category spend, the upcoming-renewal window, and edge cases. Produced a five-subscription mixed-cycle fixture and paused with clear verify, refactor and tie-break options. Found no defects; the written plan stayed outside the repo until approval. | Fixture hand-calculated (`2449.99` monthly, `29399.88` yearly) and matched against API output. Regression tests added for inactive accounts, string versus ObjectId user ids, maximum costs and boundary cases. |
| **C3** | **Component development review.** Used the dependency graph (128 nodes, 386 edges) and context-aware chat across dashboard components, connectors, review queue and add-service dialog. | Reviewed `SpendByCategoryChart`, `BudgetProgress`, `ServiceLogo`, `DiscoveryReview`, `ConnectorModal`, `HomePage`, `ConnectionsPage` and stylesheets. Found a progress-bar rounding mismatch, missing review validation notice and per-row retry, no direct Gmail connect action in the dialog, silent tracked-service refresh failure, and a missing tooltip role; confirmed token-only palette and responsive breakpoints. | Fixed the visual and `aria-valuenow` mismatch, added validation notice and per-row Retry, added Connect or Reconnect Gmail in the dialog, surfaced tracked-service refresh warnings and added the tooltip role. Confirmed decorative logos and keyboard-safe mobile tabs. Client build passes. |
| **C4** | **Testing and debugging review.** Used context-aware chat and scoped verification runs across receipt, statement, OAuth, discovery and client tests. | Confirmed a real receipt amount scoring bug where `Total incl. tax` could lose to a subtotal or plan amount. Suggested extra tests for statement merchant fallbacks, newest-cluster selection, transient token failures, dedicated encryption keys, duplicate matching, the 12-character input boundary and client payload defaults. | Fixed the total-label regex and inclusive-tax scoring. Added 10 server regression tests and extended the client test (server suite grew from 298 to 308 tests). Declined the suggestion to force Gmail reconnect on transient failures and added a test proving a 502 leaves the connection usable. All tests pass. |
| **C5** | **Refactoring and final review.** Used the code graph, Functions map and Git Tree to review layering, renewal and duplicate edges, OAuth security, shared helpers and the commit trail. | Confirmed clean controller/service/model layering, idempotent renewal sweeps, HS256 pinning, rate limits, pagination cap and signed purpose-bound OAuth state. Flagged the `TOKEN_ENCRYPTION_KEY` fallback and loose duplicate matching. During independent verification of OAuth, also found an OAuth state account-linking CSRF gap. | Bound OAuth state to an HttpOnly, SameSite=Lax browser cookie, required a dedicated 16+ character `TOKEN_ENCRYPTION_KEY` in production and validated runtime env in the Vercel handler. Declined duplicate tightening with rationale and documented the service-to-model rule. All 308 server tests, 66 client tests and 78 browser checks pass. |

Full prompts, findings, severity tables, verification details and accepted or declined suggestions are recorded in [`CODE0_USAGE.md`](CODE0_USAGE.md).

### CodeZero in action

These screenshots from the Code0 VS Code extension (shown as CodeZero in the UI) show how the review checkpoints looked in practice. CodeZero was genuinely useful here: it turned the repository into a navigable map, kept every review option explicit, and made verification faster and more confident.

| Review chat in action | Functions and route map |
| --- | --- |
| ![Code0 chat during analytics review](docs/screenshots/code0-review-chat.png) | ![Code0 functions view mapping 23 server routes](docs/screenshots/code0-functions-map.png) |
| Context-aware review chat in Planned mode with the OpenRouter free model. CodeZero paused the analytics review to offer clear choices: verify existing pipelines, refactor for clarity, or enhance the category tie-break. That structure kept the review deliberate and made the C2 checkpoint easy to verify. | The Functions view mapped all 23 server routes through controllers, schemas, middleware and uploads. Tracing the auth and validation chain became instant and made the C1 security walkthrough much easier to follow. |

| Dependency graph | Git history |
| --- | --- |
| ![Code0 dependency graph with 128 nodes and 386 edges](docs/screenshots/code0-dependency-graph.png) | ![Code0 Git Tree with verified review follow-up commits](docs/screenshots/code0-git-history.png) |
| The file graph surfaced 128 nodes and 386 edges across the repository, making module boundaries and coupling visible at a glance. It was a huge help during the final architecture and refactoring review. | The Git Tree kept every verified review fix, documentation update and deployment commit in one clean timeline. Seeing the C3 to C5 follow-up commits beside the full history made the review outcome easy to trust. |

Automated coding assistance handled scaffolding and routine implementation; CodeZero was used for the review activities above and every CodeZero suggestion was validated before adoption.
