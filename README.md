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
| **M**ongoDB | MongoDB Atlas, Mongoose 8 | Stores users, subscriptions, budgets, notifications and encrypted Gmail connections; aggregation pipelines power analytics. |
| **E**xpress | Express 4 | REST API under `/api/v1` with Zod validation, JWT auth, rate limiting and discovery endpoints. |
| **R**eact | React 18, Vite 6 | SPA with React Router, Axios, lazy-loaded Recharts and design-token CSS. |
| **N**ode.js | Node.js 20+ | Runs the API locally with cron or serverlessly on Vercel via `api/index.js`. |
| Testing | Jest, Supertest, mongodb-memory-server, Vitest, Playwright | 308 server tests, 66 client tests and 78 browser checks, plus the recorded demo. |
| Deployment | Vercel | One project serves the React SPA, Express API function and optional daily cron. |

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
| **Cross-repository code graph** | Locally indexes repositories and links symbols, routes and dependencies into one graph; only the structural map leaves the machine. | Graph view mapped Duely to **128 nodes and 386 edges**, exposing module boundaries and coupling for the architecture review. |
| **Functions and feature mapping** | Traces functions or features across repositories with exact `file:line` references from entry point to storage. | Functions view traced all **23 server routes** through controllers, schemas, middleware and uploads for the C1 auth review. |
| **Context-aware chat and impact analysis** | Adds relevant cross-repo context before prompts reach the agent, cutting token waste and previewing affected modules. | Kept analytics, auth, OAuth and discovery code in context for focused C1 to C5 findings. |
| **Plans, tasks and gated execution** | Breaks work into reviewable plans and tasks; in gated modes only plan files under `~/.code0/plans` can be written before approval. | **Planned mode** kept reviews advisory until findings and verification steps were approved. |
| **Four execution modes** | **Auto** plans large tasks and runs small ones; **Planned** gates edits on approval; **Normal** confirms each diff; **Coffee Mode** runs an approved plan while blocking commits, pushes, branch switches and destructive commands. | Used **Planned** mode for the review checkpoints, producing read-only advisory output with no unapproved edits. |
| **Scoped command permissions** | Allows exact commands such as `npm test` without chained shell commands. | Supported verification-first checks with targeted tests and the full suite. |
| **Visual Git tree and inline blame** | Commit graph, file history, inline blame and AI-assisted commit summaries in the CodeZero panel. | Git Tree tracked every review fix, docs update and deployment commit from C1 to C5 in one timeline. |
| **Team graph sharing** | Adds local checkouts or shares a window's repositories with a Frigga organization for one shared graph. | Single-repo submission; ready for multi-repo team workflows. |
| **Bring-your-own-agent and OpenRouter** | Works with Claude Code, Codex and Copilot, or connects to free and paid models through OpenRouter. | Review chat ran with the CodeZero agent and OpenRouter free model, as shown in the chat screenshot. |

### Review checkpoints and results

CodeZero was used at three defined checkpoints: C1, C2 and one combined C3 to C5 review session. The table splits the combined findings by checkpoint for readability. Every suggestion was independently inspected and tested before adoption.

| Checkpoint | Focus and CodeZero evidence | Key findings | Verified outcome |
| --- | --- | --- | --- |
| **C1** | **Auth and backend security.** Functions map (23 routes) and context-aware chat. | Reported missing rate limiting on subscription routes, unrestricted JWT algorithms and deep pagination. | All 3 reproduced and fixed with tests: per-user limiter (300 requests per 15 minutes), HS256-only verification and page cap 1000. |
| **C2** | **Analytics and renewal window.** Context-aware chat in Planned mode with OpenRouter free model. | Reviewed aggregation pipelines, upcoming window and edge cases; produced a five-subscription fixture. Found no defects. | Hand-calculated totals (`2449.99` monthly, `29399.88` yearly) matched the API; regression tests added for inactive accounts, user id types, max costs and boundaries. |
| **C3** | **Component development.** Dependency graph (128 nodes, 386 edges) and chat across dashboard, connectors, review queue and dialog. | Found progress-bar rounding mismatch, missing review validation/retry UX, no Gmail connect action, silent tracked-service failure and missing tooltip role; confirmed token-only palette and responsive layout. | Fixed `aria-valuenow`/width mismatch, added validation notice and per-row Retry, Connect/Reconnect Gmail, refresh toast and tooltip role. Client build passes. |
| **C4** | **Testing and debugging.** Context-aware chat and scoped verification across receipt, statement, OAuth, discovery and client tests. | Confirmed `Total incl. tax` receipt scoring bug; suggested extra tests for merchant fallbacks, cluster anchor, transient token failures, dedicated keys, duplicates, 12-character boundary and payload defaults. | Fixed total scoring and added 10 server tests (298 to 308) plus a client test. Declined forced reconnect on a transient 502 and added a test proving the connection stays usable. |
| **C5** | **Refactoring and final review.** Code graph, Functions map and Git Tree for layering, renewals, duplicates, OAuth and helpers. | Confirmed clean layering, idempotent renewals, HS256 pinning, rate limits, pagination cap and signed OAuth state. Flagged token-key fallback and loose duplicate matching; independently found an OAuth state CSRF gap. | Bound OAuth state to an HttpOnly cookie, required a 16+ character production token key, added Vercel env validation and declined duplicate tightening. All 308 server tests, 66 client tests and 78 browser checks pass. |

Full prompts, findings, severity tables, verification details and accepted or declined suggestions are recorded in [`CODE0_USAGE.md`](CODE0_USAGE.md).

### CodeZero in action

These screenshots from the Code0 VS Code extension (shown as CodeZero in the UI) show how the review checkpoints looked in practice. CodeZero was genuinely useful here: it turned the repository into a navigable map, kept every review option explicit, and made verification faster and more confident.

| Review chat in action | Functions and route map |
| --- | --- |
| ![Code0 chat during analytics review](docs/screenshots/code0-review-chat.png) | ![Code0 functions view mapping 23 server routes](docs/screenshots/code0-functions-map.png) |
| Context-aware review chat in Planned mode with the OpenRouter free model. CodeZero paused the analytics review with clear verify, refactor and tie-break options, keeping C2 deliberate and easy to verify. | The Functions view mapped all 23 server routes through controllers, schemas, middleware and uploads, making the C1 auth walkthrough easy to follow. |

| Dependency graph | Git history |
| --- | --- |
| ![Code0 dependency graph with 128 nodes and 386 edges](docs/screenshots/code0-dependency-graph.png) | ![Code0 Git Tree with verified review follow-up commits](docs/screenshots/code0-git-history.png) |
| The 128-node, 386-edge graph exposed module boundaries and coupling at a glance during the final architecture review. | Git Tree tracked every verified fix, documentation update and deployment commit from C1 to C5 in one timeline, making the review outcome easy to trust. |

Automated coding assistance handled scaffolding and routine implementation; CodeZero was used for the review activities above and every CodeZero suggestion was validated before adoption.
