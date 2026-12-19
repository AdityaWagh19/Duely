# Code0 Usage Record — Duely

This document is a professional record of the AI-assisted development activities performed with **Code0** (the `frigga.code0` VS Code extension) during the development of Duely.

Each entry describes a real development activity that has already taken place. Entries are appended progressively as activities complete — planned work is tracked in `plans/progress.md`, not here. Every Code0 suggestion was independently inspected, tested and corrected where necessary; suggestions and verified implementation are distinguished explicitly.

## Activities

### C1 — Auth flow walkthrough and Phase 1 backend security review

| Field | Detail |
|---|---|
| Date | 2026-12-19 |
| Category | Review & understanding |
| Tool | Code0 (`frigga.code0` 2.3.5) inside VS Code |
| Checkpoint | C1 (Phase 1 backend) |
| Follow-up commit | `a72d386` |
| Status | Completed and independently verified |

**Activity**

Explain how the protected subscription endpoints (`GET /api/v1/subscriptions` and `PATCH /api/v1/subscriptions/:id`) authenticate, authorize and scope data per user, and perform a focused security/validation review of the Phase 1 Express backend.

**Context**

Phase 1 had just delivered the Express 4 + Mongoose 8 + Zod backend: auth (register, login, `GET`/`PATCH /auth/me`), subscription CRUD, models and middleware, with 121 passing tests. The developer opened the repository in VS Code and sent Code0 a prompt naming the files to read (`middleware/auth.js`, `services/auth.service.js`, `controllers/auth.controller.js`, `routes/auth.routes.js`, `models/User.js`, `models/Subscription.js`, `services/subscription.service.js`, `controllers/subscription.controller.js`, `routes/subscription.routes.js`, `schemas/subscription.schema.js`, `schemas/common.js`, `middleware/validate.js`, `middleware/errorHandler.js`, `app.js`) and asking three questions:

1. Explain step by step how `GET /api/v1/subscriptions` and `PATCH /api/v1/subscriptions/:id` are authenticated, authorized and user-scoped.
2. Review those files for security and validation gaps (IDOR/user scoping, weak validation, mass assignment, error leaks, rate limiting, JWT handling, injection, date handling).
3. For each finding give severity, file/line, why it matters, and a concrete fix, distinguishing real issues from non-issues.

Code0 read the files interactively (reported "Read 14 files", then "Read 5 files" to include `routes/index.js`, `utils/constants.js`, `utils/dates.js`, `utils/AppError.js` and `utils/asyncHandler.js`) and returned an advisory written review. It did not edit repository files; the developer pasted its response for verification.

**Code0 involvement**

- **Walkthrough:** traced the shared gate (`router.use(auth)` → Bearer extraction, `jwt.verify`, user load into `req.user`) and showed that `req.user._id` — never client input — is passed into `subscription.service.js`. Described list scoping (`filter = { userId }`) and the `findOneAndUpdate({ _id: id, userId })` ownership guard on PATCH, plus the hard-coded `UPDATE_FIELDS` allowlist and generic `404` for foreign/missing ids.
- **Security findings reported:**
  1. *Medium* — no rate limiting on subscription routes (`authLimiter` covered only register/login).
  2. *Low* — `jwt.verify(token, env.jwtSecret)` did not restrict the accepted JWT algorithm.
  3. *Low* — `page` allowed values up to 100,000, enabling an expensive `skip()` (up to ~10M rows at limit 100).
- **Confirmed non-issues:** IDOR/user scoping, mass assignment (`UPDATE_FIELDS`, strict Zod objects), NoSQL/regex injection (`escapeRegex`, strict ObjectId and enum validation), error-leak hygiene, UTC date-only validation, auth rate limiting, and minimal JWT payload (`{ sub }`).
- **Minor observations:** the `MulterError` branch in `errorHandler.js` was unreferenced at that time; `validate.js` and `errorHandler.js` duplicate issue-to-`{ field, message }` mapping.

**Verification**

Each finding and non-issue was checked independently against the code and covered by a regression test where it was real:

| Code0 finding | Independent verification | Resolution |
|---|---|---|
| Missing rate limiting on subscription routes | Confirmed: `subscription.routes.js` used only `auth`; `rateLimit.js` exported only `authLimiter`. | Refactored `rateLimit.js` around a testable `createLimiter` factory; added `userApiLimiter` (300 requests / 15 min, keyed by `req.user._id`) mounted after `auth` on `/subscriptions/*`. Added `unit/rateLimit.test.js` exercising the real middleware with small limits: requests up to the limit succeed, the next returns `429 RATE_LIMITED`, buckets are isolated per user, and the default test-env skip works. |
| Unrestricted JWT algorithm | Confirmed: verification omitted `algorithms` and signing did not pin the algorithm. | Signing now sets `algorithm: 'HS256'`; `auth` middleware verifies with `{ algorithms: ['HS256'] }`. Added an integration test that an `HS512`-signed token using the correct secret is rejected with `401 UNAUTHORIZED` (this test would have returned `200` before the fix). |
| Deep pagination (`page` max 100,000) | Confirmed in `schemas/subscription.schema.js`. | Capped `page` at 1000 (max `skip` 99,900 rows) and added `page=1001` to the rejected-query integration cases (`400 VALIDATION_ERROR`). |
| Multer error branch "dead code" | Partially valid only for Phase 1; `multer` is already a dependency for the Phase 5 CSV upload. | Kept intentionally; will be exercised by the CSV import tests. |
| Duplicated issue formatting (`validate.js` / `errorHandler.js`) | Confirmed cosmetic duplication; behavior is consistent. | Deliberately left unchanged in this activity (no functional risk). |

`DESIGN.md` and `DUELY_MASTER_DOC.md` were updated to document the per-user API limiter, HS256-only JWT verification and the pagination cap. All changes were implemented by the assistant; Code0 produced the initial review only.

**Outcome**

- All three real findings fixed with regression coverage in commit `a72d386`.
- Full suite: **126 tests passing across 5 suites** (`npm test` in `server/`), up from 121.
- Phase 1 closed; security documentation matches the implemented behavior.
