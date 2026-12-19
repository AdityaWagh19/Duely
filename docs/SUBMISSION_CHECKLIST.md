# Frigga Cloud Internship Submission Checklist

**Candidate:** Aditya Wagh  
**Role:** Software Developer Intern, Frigga Cloud Labs  
**Project:** Duely, a MERN subscription spend tracker  
**Repository:** https://github.com/AdityaWagh19/Duely  
**Demo video:** `docs/demo/duely-demo.mp4` in the repository (107 seconds, captions on screen and in `docs/demo/duely-demo.srt`)  
**Demo account:** `demo@duely.app` / `DemoPass123!` (one click via **Try the live demo** on the login page)

Use this file as the final pre-submission pass. Items marked **Done** have been implemented and verified in this workspace.

## 1. Application development

| Requirement | Status | Evidence |
| --- | --- | --- |
| Identify a practical problem and define core features/workflows | Done | README "What it does" and "How discovery works"; problem statement in README intro |
| Functional React frontend | Done | `client/src`: public homepage, auth, dashboard, subscriptions, budgets, connectors, discovery review, settings, CSV tools, 404 |
| Backend APIs with Node.js and Express.js | Done | `server/src/app.js`, routes, controllers, services; API table in README |
| MongoDB data storage | Done | Mongoose models for User, Subscription, Budget, Notification and MailConnection; Atlas used for live runs, memory server for tests |
| Appropriate validation and error handling | Done | Zod schemas, central error handler, typed error envelopes, client field errors, upload validation; covered by server tests |
| Functional and easy to use | Done | 78 Playwright browser checks; demo recording from fresh signup to tracking; responsive at 360 px, 390 px and 1440 px; no developer-facing copy in the UI |

## 2. Code quality

| Requirement | Status | Evidence |
| --- | --- | --- |
| Structured, maintainable architecture | Done | Thin controllers, tested services, pure helpers, shared middleware; separate client API modules, contexts and components; see `docs/DESIGN.md` |
| Clean, readable code and conventions | Done | Consistent naming, small modules, no duplicated Express app for Vercel; design tokens instead of raw colors |
| Proper API handling and database integration | Done | Axios interceptors, strict envelopes, user-scoped queries, indexes, cached serverless DB connection, encrypted OAuth tokens |
| Common errors handled appropriately | Done | 400/401/404/409/413/429/502/503/500 paths mapped centrally; errors shown inline, as alerts or toasts; 401 clears the session |
| No secrets in the repository | Done | `.env` files are git-ignored; only `.env.example` placeholders are tracked |

## 3. Testing and debugging

| Requirement | Status | Evidence |
| --- | --- | --- |
| Test major application workflows | Done | Server: 298 Jest tests across 18 suites. Client: 66 Vitest tests across 6 files. Browser: 78 Playwright checks across desktop and mobile. Commands in README |
| Identify and fix bugs | Done | Examples fixed during verification: icon-only action buttons collapsed from CSS padding cascade; dashboard grid overflowed at 390 px; review queue now reports partial adds alongside duplicates; CSV failure rows use 1-based file rows including header; Gmail reconnect state handled on expired grants; developer configuration text removed from the UI |
| Validate API responses and database operations | Done | Integration tests use `mongodb-memory-server` with isolated test databases; assertions cover envelopes, status codes, persistence, cascades, user isolation and the Vercel serverless handler |
| Document known limitations | Done | README "Known limitations" |

## 4. Code0 AI development tool

Requirement: use the Code0 VS Code extension (`frigga.code0`) and document 3 to 5 activities explaining how it helped, what was independently verified and the final outcome.

| Activity | Category | Status | Record |
| --- | --- | --- | --- |
| C1: Auth flow walkthrough and backend security review | Review and understanding | Done and verified | `docs/CODE0_USAGE.md` (C1). Three findings fixed with regression tests: per-user API rate limit, HS256-only JWT verification, page cap of 1000 |
| C2: Analytics pipeline and upcoming renewal review | API creation and database integration | Done and verified | `docs/CODE0_USAGE.md` (C2). Mixed-cycle fixture independently hand-calculated and added as regression tests alongside edge cases |
| Combined C3 to C5: component review, test and debugging review, final refactoring review | Component development, testing/debugging, refactoring | **Remaining developer action** | Run the prompt in the Appendix in VS Code with Code0, paste the response back for independent verification, then append the genuine activity to `docs/CODE0_USAGE.md` and update the README AI section |

The README AI section summarizes C1 and C2 now. Only what Code0 actually returns is recorded; nothing is attributed to Code0 without a real session.

## 5. GitHub submission requirements

| Requirement | Status | Evidence / action |
| --- | --- | --- |
| Public GitHub repository | Verify before sending | https://github.com/AdityaWagh19/Duely; run `gh repo view AdityaWagh19/Duely --json visibility,url`; make public if needed |
| README: project name and description | Done | `README.md` intro |
| README: features and functionality | Done | `README.md` "What it does" and "How discovery works" |
| README: technologies used | Done | `README.md` "Tech stack" |
| README: application architecture | Done | One high-level Mermaid diagram plus concise architecture bullets |
| README: setup and installation instructions | Done | `README.md` "Getting started" |
| README: instructions to run the application | Done | `README.md` "Getting started", seed and demo account |
| README: screenshots or short demonstration | Done | Embedded screenshots, `docs/screenshots/`, 107 second demo video and subtitles |
| README: AI development experience with 3 to 5 Code0 tasks | Partially done | C1 and C2 documented; complete C3 to C5 and update the README summary to list three recorded activities |
| No em dashes in README | Done | Checked in README and checklist |
| No unnecessary process docs or scratch files in the tree | Done | Archived out of the repository to `.tmp/archive/`; root holds README, docs, app code, tests and deployment config only |

## 6. Demo and demonstration links

| Item | Status | Notes |
| --- | --- | --- |
| End-to-end screen recording | Done | `docs/demo/duely-demo.mp4`, 1600x900, 107 seconds, H.264 + AAC, recorded with Playwright from a fresh signup through discovery, budgets, alerts, dashboard and CSV export |
| Subtitles | Done | Burned in at the bottom centre and provided as `docs/demo/duely-demo.srt` |
| Music | Done | "Getting it Done" by Kevin MacLeod (incompetech.com), Creative Commons Attribution 4.0, credited in the README and outro |
| Screenshots | Done | `docs/screenshots/` includes homepage, dashboard, connectors, discovery review, budgets, subscriptions, settings, notifications, CSV and mobile views |
| Live demo URL (optional) | Optional | Deploy to Vercel if desired using README "Deploy to Vercel". Not required for the core submission; include the URL if deployed |

## 7. Gmail OAuth status

- The Gmail OAuth flow is implemented end to end: connect URL with signed state, callback token exchange, encrypted refresh token storage, Gmail search and parsing, reconnect handling, disconnect with revoke, and UI source card shown only when credentials are configured.
- Live Gmail login cannot run until a Google Cloud OAuth web client is added. The developer must create credentials and set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` and `TOKEN_ENCRYPTION_KEY`, following README "Enable Gmail sync (optional)".
- Outlook and other mailbox providers are explicitly documented as future additions. No unfinished provider buttons or environment variable names are visible to end users.
- If Gmail sync is shown in the submission, add the production redirect URI in Google Cloud and Vercel environment variables. If it is not configured, leave it disabled; receipt scanning and bank statement scanning work out of the box.

## 8. Final commands before submission

```bash
cd server && npm test              # 298 tests across 18 suites
cd server && npm run test:coverage # coverage report above 70% target
cd client && npm test              # 66 tests across 6 files
cd client && npm run build         # production build
cd server && npm run seed          # reset demo account to pristine data
git status                         # confirm only intended files are staged
git push origin main
gh repo view AdityaWagh19/Duely --json visibility,url
```

Verify that `server/.env` is not tracked (`git ls-files | grep .env` should list only `.env.example` files). Rotate the Atlas database password and JWT secret if any credential was ever shared outside the local `.env`.

## 9. Remaining developer actions before sending the application

- [ ] Run the combined C3 to C5 Code0 prompt in the Appendix inside VS Code with the Code0 extension and paste the response back for independent verification and documentation.
- [ ] Update the README AI section and `docs/CODE0_USAGE.md` with the verified combined activity (3 or more documented Code0 activities total).
- [ ] Optional: create Google Cloud OAuth credentials and enable Gmail sync.
- [ ] Optional: deploy to Vercel and add the live URL to the README and submission email.
- [ ] Push all changes and confirm the repository is public.
- [ ] Send the submission email with the public GitHub link, demo video link and any deployment link before the 72 hour deadline.

---

## Appendix: combined Code0 prompt (C3 to C5)

Paste this in VS Code with Code0 after reading the repository:

> You are reviewing the Duely MERN subscription tracker before release. This is one combined review covering three Code0 checkpoints: component development (C3), testing and debugging (C4), and final refactoring review (C5). Do not edit files; return an advisory written review with findings grouped by checkpoint.
>
> Context files to read: `README.md`, `docs/DESIGN.md`, `client/src/pages/HomePage.jsx`, `client/src/pages/ConnectionsPage.jsx`, `client/src/components/DiscoveryReview.jsx`, `client/src/components/ConnectorModal.jsx`, `client/src/components/SpendByCategoryChart.jsx`, `client/src/components/BudgetProgress.jsx`, `client/src/components/ServiceLogo.jsx`, `client/src/styles/tokens.css`, `client/src/styles/home.css`, `client/src/styles/connections.css`, `client/src/styles/refresh.css`, `server/src/services/receipt.service.js`, `server/src/services/statement.service.js`, `server/src/services/mailbox.service.js`, `server/src/services/mailProviders.js`, `server/src/services/discovery.service.js`, `server/src/tests/unit/discovery.test.js`, `server/src/tests/integration/discovery.test.js`, `server/src/tests/integration/mailbox.test.js`, `client/src/tests/discovery.test.js`.
>
> C3 component development: review the dashboard chart and budget progress components, the connectors flow, discovery review queue, connector modal and real logo component against the actual API shapes and design tokens. Check state handling, error/loading states, accessibility, duplicate handling and responsive behaviour.
>
> C4 testing and debugging: review the receipt parser, statement recurrence detector, Gmail OAuth service and discovery tests for real bugs, missing edge cases or weak assertions. Suggest concrete tests or fixes, and call out any mutation-style holes where a broken implementation would still pass.
>
> C5 refactoring and final review: review controller/service boundaries, renewal and duplicate edge cases, OAuth security, shared helpers and code quality. Give each finding a severity, file and line, why it matters, and a concrete fix. Clearly separate real issues from non-issues and confirm no files were modified.
