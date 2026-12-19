# Duely — Progress Tracker

> Live status document. Update at every phase boundary or significant change.

**Last updated:** 2026-12-19
**Current phase:** Phase 0 complete → starting Phase 1 (Backend foundation)
**Overall status:** In progress

---

## 1. Phase tracker

| Phase | Scope | Status | Notes |
|---|---|---|---|
| 0 | Review, specification, planning | **Done** | Docs rewritten, plans created, repo initialized and connected to `origin` |
| 1 | Backend foundation: auth + subscription CRUD | **In progress** | Next up |
| 2 | Analytics, budgets, renewal engine, notifications | Not started | Code0 C2 embedded |
| 3 | Frontend foundation: design system, auth, app shell | Not started | |
| 4 | Core product UI: dashboard, subscriptions, budgets, notifications, settings | Not started | Code0 C3 embedded |
| 5 | CSV import/export (backend + UI) | Not started | Code0 C4 embedded |
| 6 | QA, docs, release readiness | Not started | Code0 C5 embedded; needs MongoDB URI for live verification |
| 7 | Deployment (optional) | **Blocked** | Requires developer accounts/credentials |

---

## 2. Completed work

### Phase 0
- Read and audited original `DUELY_MASTER_DOC.md` and `DESIGN.md`.
- Identified and corrected: design-file role/path conflicts, CTA-color contradictions in the style reference, missing semantic/status/chart tokens, `date-fns` local-time month arithmetic risk, `PATCH` vs `PUT` update semantics, CSV round-trip gaps (missing `autoRenew`/`notes`), stale relative notification wording, free-tier cron gap (lazy refresh), ambiguous budget threshold rounding, unknown-category CSV handling, notification lifecycle on subscription changes, query/sort parameter definitions, register auto-login decision, `CODE0_LOG.md` vs `CODE0_USAGE.md`.
- Rewrote `DUELY_MASTER_DOC.md` as the main specification; rewrote `DESIGN.md` as technical design + Dock-adapted UI design system.
- Created `plans/README.md`, `plans/IMPLEMENTATION_ROADMAP.md`, `plans/progress.md`.
- Initialized git repository (baseline commit of original docs), connected `origin` to `https://github.com/AdityaWagh19/Duely.git`.

---

## 3. Pending work (next actions)

1. Phase 1: scaffold server, middleware, models, UTC/money utils, auth, subscription CRUD, unit + integration tests.
2. Pause at **Code0 C1** (review & understanding) — developer runs Code0 in VS Code; verify findings, fix real issues, record in `CODE0_USAGE.md`.
3. Phase 2: analytics, budgets, renewal engine, notifications, cron + lazy refresh, tests.
4. Pause at **Code0 C2** (analytics aggregation pipelines).

---

## 4. Blocked tasks and inputs required from developer

| Input / decision | Why it is needed | Status |
|---|---|---|
| `MONGODB_URI` in `server/.env` (Atlas connection string or local MongoDB) | Running the seeded app against a real database, browser E2E verification, screenshots | **Requested** — developer to set up and place URI in `server/.env` (not shared in chat) |
| Code0 participation at checkpoints C1–C5 | Required AI-assisted development activities; results must be genuine and verified | Pending — C1 requested after Phase 1 backend is ready |
| GitHub push authorization | Push commits to `origin` (`AdityaWagh19/Duely`) | Available via authenticated `gh` CLI (account `AdityaWagh19`) |
| Deployment accounts/credentials (Render, Vercel, Atlas) | Phase 7 live demo only; optional | Not requested yet |
| Git author identity (optional) | Repo-local placeholder `Duely Dev <dev@duely.local>` is in use | Developer may override |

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
| Server unit tests (money, dates, budget, CSV rows) | Not started | — | |
| Server integration tests (auth, subscriptions, analytics, budgets, renewals, CSV) | Not started | — | `mongodb-memory-server` |
| Client unit tests (Vitest: formatting/errors) | Not started | — | |
| Client production build | Not started | — | |
| Browser / E2E verification against real DB | Blocked | — | Needs `MONGODB_URI` |
| Coverage target (≥ 70% services/middleware/utils) | Not started | — | |

---

## 7. Code0 activities

| # | Category | Planned task | Status | Recorded in `CODE0_USAGE.md` |
|---|---|---|---|---|
| C1 | Review & understanding | Explain auth flow; review auth/Subscription backend for security & validation gaps | Pending (after Phase 1) | No |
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
