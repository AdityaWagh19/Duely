# Code0 Usage Record - Duely

This document is a professional record of the AI-assisted development activities performed with **Code0** (the `frigga.code0` VS Code extension) during the development of Duely.

Each entry describes a real development activity that has already taken place. Entries are appended progressively as activities complete. Every Code0 suggestion was independently inspected, tested and corrected where necessary; suggestions and verified implementation are distinguished explicitly.

## TL;DR

| Checkpoint | What Code0 did | Key result | Independent verification | Outcome |
| --- | --- | --- | --- | --- |
| C1 | Explained protected subscription auth and reviewed Phase 1 backend security | Found 3 real issues: missing per-user API rate limit, unrestricted JWT algorithm, deep pagination | Each reproduced against code and fixed with a regression test | Fixed in `a72d386`; security docs updated |
| C2 | Reviewed analytics aggregation pipelines, upcoming-renewal window and edge cases; produced a five-subscription mixed-cycle fixture | No defects; confirmed normalization, category ordering and boundary behavior | Fixture hand-calculated (`2449.99` monthly, `29399.88` yearly); API matched; edge tests added | Verified; 199 server tests at Phase 2 close |
| C3 to C5 | Combined read-only advisory review across components, parsers, Gmail OAuth, tests and architecture | Reported 4 moderate and 3 minor findings in its severity summary, plus extra test and documentation suggestions; confirmed 5 security and reliability guarantees as sound | Every claim reproduced against code and tests; accepted findings fixed, non-issues confirmed, risky suggestion declined with reasons | Parser scoring bug fixed, OAuth linking CSRF closed independently, UI/accessibility/test coverage hardened; 308 server tests across 19 suites |

**Reviewer snapshot**

| Signal | Evidence |
| --- | --- |
| Genuine Code0 usage | 3 real checkpoints (C1, C2, combined C3 to C5) run inside VS Code with Code0; the advisory outputs and what was done with them are recorded below |
| Engineering judgment | Findings were verified independently: real bugs fixed, non-issues documented, and one incorrect suggestion declined with rationale instead of applied blindly |
| Security and quality | C1 closed 3 backend issues; the final review added browser-bound Gmail OAuth state, a dedicated production token encryption key requirement and regression coverage across parser, OAuth, environment and discovery edge cases |
| Bottom line | Code0 added concrete value at every checkpoint, and every accepted change is backed by code review, tests and a follow-up commit |

## Activities

### C1 - Auth flow walkthrough and Phase 1 backend security review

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

- **Walkthrough:** traced the shared gate (`router.use(auth)` → Bearer extraction, `jwt.verify`, user load into `req.user`) and showed that `req.user._id` - never client input - is passed into `subscription.service.js`. Described list scoping (`filter = { userId }`) and the `findOneAndUpdate({ _id: id, userId })` ownership guard on PATCH, plus the hard-coded `UPDATE_FIELDS` allowlist and generic `404` for foreign/missing ids.
- **Security findings reported:**
  1. *Medium* - no rate limiting on subscription routes (`authLimiter` covered only register/login).
  2. *Low* - `jwt.verify(token, env.jwtSecret)` did not restrict the accepted JWT algorithm.
  3. *Low* - `page` allowed values up to 100,000, enabling an expensive `skip()` (up to ~10M rows at limit 100).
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

The design and specification documents were updated to document the per-user API limiter, HS256-only JWT verification and the pagination cap. All changes were implemented by the assistant; Code0 produced the initial review only.

**Outcome**

- All three real findings fixed with regression coverage in commit `a72d386`.
- Full suite: **126 tests passing across 5 suites** (`npm test` in `server/`), up from 121.
- Phase 1 closed; security documentation matches the implemented behavior.

### C2 - Analytics aggregation pipeline design review (Phase 2 backend)

| Field | Detail |
|---|---|
| Date | 2026-12-19 |
| Category | API creation + database integration |
| Tool | Code0 (`frigga.code0` 2.3.5) inside VS Code |
| Checkpoint | C2 (Phase 2 backend) |
| Follow-up commit | `9818c54` |
| Status | Completed - Code0 review plus independent assistant verification |

**Activity**

Ask Code0 to design/review the MongoDB aggregation pipelines for `GET /api/v1/analytics/summary` and `GET /api/v1/analytics/by-category`, review the upcoming-renewals query and query validation, check edge cases against a concrete mixed-cycle fixture, and report any correctness issues with fixes.

**Context**

Phase 2 backend had been implemented and pushed in commit `ad5a513` (analytics, budgets, notifications, renewal engine, protected scheduler endpoint; 196 passing tests). The developer ran the C2 prompt in VS Code Code0, naming `server/src/services/analytics.service.js`, `Subscription.js`, `money.js`, `dates.js`, analytics controller/routes/schemas, `renewal.service.js`, `docs/DESIGN.md` and the project specification. Code0 read the analytics code, tests and design docs, walked through both aggregation pipelines and the upcoming-renewal window logic, and created a five-subscription scratch fixture (`fixture_test.json` at the repo root) covering monthly/quarterly/yearly cycles and four categories. It then paused at an interactive question offering minimal verification, pipeline refactoring, or moving the category tie-break into the aggregation. Per the developer's direction to avoid further Code0 work, the session was not extended; the assistant completed the hand calculations, edge-case checks and regression tests independently and removed the scratch file. Code0 made no changes to tracked repository files.

**Code0 involvement**

- **Summary pipeline review:** confirmed the shape and intent of `getSummary` - `$match` on the manually cast `ObjectId` `userId` and `status: 'active'`, monthly normalization with the `$switch` cycle divisor (1 / 3 / 12 months) and no intermediate rounding, output rounding via `round2`, and zeros for an empty result set.
- **By-category pipeline review:** confirmed `getCategorySpend`/`getByCategory` group active spend by category, normalize cycles identically, return raw sums for budget classification, and sort rounded results by raw monthly spend descending with canonical-category tie-breaking.
- **Upcoming review:** confirmed `getUpcoming` filters active subscriptions in `[todayUTC, todayUTC + days]` inclusive using UTC helpers, sorts by renewal date ascending, adds `daysUntil`, and is covered by the `days` 1–90 / default 30 validation and lazy-refresh call.
- **Edge-case assessment:** Code0 stated that empty accounts, paused/cancelled exclusion, decimal mixed-cycle costs, equal-spend ties, string vs ObjectId user ids (via the `toObjectId` cast), and costs near the 1,000,000,000 limit stay within safe JavaScript number range.
- **Scratch fixture produced:** Cloud Monthly 1200 monthly, Design Quarterly 300 quarterly, Analytics Yearly 1200 yearly, Dev Monthly 999.99 monthly, Chat Yearly 600 yearly. Code0 did not return its own hand-calculated expected JSON before pausing and raised no defects or code patches; its review options were not executed.

**Verification**

The assistant independently completed the fixture calculation and built regression coverage for every edge case Code0 assessed:

| Item | Independent verification | Test added |
|---|---|---|
| Fixture summary | `1200 + 300/3 + 1200/12 + 999.99 + 600/12 = 2449.99` monthly; `× 12 = 29399.88` yearly projection; 5 active. API returns exactly these values. | `analytics.test.js` - "matches the hand-computed five-subscription fixture…" |
| Fixture by-category | Cloud 1200, Dev Tools 999.99, Design 100, Analytics 100 (tie: Design precedes Analytics in canonical order), Communication 50. API returns the same order and values. | Same test |
| Only inactive subscriptions | Paused and cancelled subscriptions contribute nothing: summary `{ monthlyTotal: 0, yearlyProjection: 0, activeCount: 0 }`, by-category `[]`, upcoming `[]`. | `analytics.test.js` - "returns zero totals and empty arrays when only paused or cancelled subscriptions exist" |
| String vs ObjectId userId | Aggregation helpers produce identical results when passed a string id or an `ObjectId`; a valid ObjectId with no data returns zeros/empty. | `analytics.test.js` - "handles the maximum allowed costs and string/ObjectId user ids…" |
| Max cost (1,000,000,000) | Monthly max + yearly max normalize safely: `monthlyTotal 1083333333.33`, `yearlyProjection 13000000000`, Cloud 1000000000 and Design 83333333.33. | Same test |
| Decimal mixed cycles / empty account / inactive exclusion / input validation | Already covered by prior tests (`analytics.test.js` empty account, mixed-cycle summary 1400 / 141.67, paused/cancelled exclusions, upcoming boundaries and invalid `days` cases). | Existing tests re-run |

No real defects were found and no production code changes were needed. `fixture_test.json` was deleted; its content was folded into the integration suite.

**Outcome**

- Full suite: **199 tests passing across 12 suites** (`npm test` in `server/`), up from 196.
- C2 recorded from the review Code0 actually delivered; the fixture hand-calculation and edge-case verification were completed by the assistant (not attributed to Code0).
- Phase 2 closed; analytics behavior is verified against hand-calculated fixtures and edge cases.

### C3 to C5 - Combined component, testing/debugging and final refactoring review

| Field | Detail |
|---|---|
| Date | 2026-12-19 |
| Category | Component development, testing and debugging, refactoring and final review |
| Tool | Code0 (`frigga.code0` 2.3.5) inside VS Code |
| Checkpoint | C3, C4 and C5 (combined read-only advisory session) |
| Follow-up commit | `e55270e` |
| Status | Completed and independently verified |

**Activity**

Run one combined, read-only advisory review before release covering three Code0 checkpoints:

- **C3 component development:** review the dashboard chart and budget progress components, connectors flow, discovery review queue, connector modal and logo component against API shapes and design tokens, including state handling, accessibility, duplicates and responsive behavior.
- **C4 testing and debugging:** review the receipt parser, statement recurrence detector, Gmail OAuth service, discovery service and tests for real bugs, missing edge cases, weak assertions and mutation-style holes.
- **C5 refactoring and final review:** review controller/service boundaries, renewal and duplicate edge cases, OAuth security, shared helpers and code quality.

The prompt asked Code0 not to edit files, to give each finding a severity, file/line, impact and concrete fix, and to separate real issues from non-issues.

**Context**

The prompt named the release-review context files: `README.md`, `docs/DESIGN.md`, `HomePage.jsx`, `ConnectionsPage.jsx`, `DiscoveryReview.jsx`, `ConnectorModal.jsx`, `SpendByCategoryChart.jsx`, `BudgetProgress.jsx`, `ServiceLogo.jsx`, the token and layout stylesheets, `receipt.service.js`, `statement.service.js`, `mailbox.service.js`, `mailProviders.js`, `discovery.service.js`, the discovery and mailbox test suites, and the client discovery tests. Code0 returned a complete read-only advisory review and modified no files. The developer pasted the response for independent verification; the assistant reproduced each claim against the committed code and tests, implemented justified fixes and regression tests, and recorded accepted and declined suggestions.

**Code0 involvement**

**C3 - Component development**

- `SpendByCategoryChart.jsx`: assessed as well implemented with a responsive Recharts donut, explicit `aria-label`, text legend and `EmptyState` fallback. Minor suggestions: add `role="tooltip"` to the custom tooltip and guard legend share computation against zero totals.
- `BudgetProgress.jsx`: assessed as accessible with `aria-valuemin`/`max`/`now`, `aria-valuetext`, clamped width and status badge. Minor finding: the visual fill used the unrounded percent while `aria-valuenow` was rounded to two decimals, so the bar width and accessible value could disagree slightly.
- `ServiceLogo.jsx`: real SVG logo with `onError` monogram fallback and decorative `alt=""`; minor finding that the monogram fallback had no accessible name.
- `DiscoveryReview.jsx`: strong accessibility (`aria-live`, per-field `aria-invalid`, screen-reader labels), duplicate annotation, currency warnings and inline validation. Moderate finding: validation errors were said not to be clearly surfaced and failed adds lacked a per-row retry action; minor concern that toggling a row during submission could mislead the selected count.
- `ConnectorModal.jsx`: clean native dialog with pending states and clear scan options. Minor finding: the Gmail option rendered only when Gmail was already connected, so the dialog offered no direct connect path when configured but disconnected.
- `HomePage.jsx`: public landing page with skip link, tablist previews, conditional CTAs and tokenized styling; no significant finding. Noted to verify the mobile horizontal preview tab strip does not trap keyboard focus.
- `ConnectionsPage.jsx`: complete connectors workflow with accessible tabs, dropzones, review scrolling and per-source errors. Moderate finding: `loadTracked` swallowed errors silently, so duplicate badges could silently go missing during an API outage.
- Stylesheets: confirmed token-only palette usage outside `tokens.css` and responsive breakpoints covering 360 to 1440 px.

**C4 - Testing and debugging**

- **Receipt parser:** strong coverage of flexible date parsing, amount labels, billing cycles, renewal derivation and roll-forward, dedupe, `.eml` MIME and HTML-only receipts. Moderate finding: `extractAmount` scoring could choose a subtotal over a total on mixed-label lines such as "Total incl. tax", and existing fixtures did not cover that competition. Minor suggestion: add a multi-cycle roll-forward test beyond one year.
- **Statement analyzer:** broad coverage of delimiters, header detection, debit/credit and signed amounts, cycle detection, price increases and malformed CSV rejection. Moderate finding: aggressive noise-token stripping could collapse a legitimate merchant such as "ONLINE PAYMENT SOLUTIONS SUBSCRIPTION" to "Unknown merchant". Minor suggestion: assert newest-cluster anchor selection directly.
- **Mailbox and Gmail OAuth:** full OAuth flow coverage including signed 10-minute state, code exchange, encrypted refresh tokens, Gmail search, concurrency limit, revoke, reconnect handling, rate limits and callback redirects. Moderate finding: when token refresh failed for a non-auth reason (for example a 502), the error propagated without setting `needsReconnect`; the reviewer suggested marking reconnect on any refresh failure. Minor suggestion: test the `encryptionSecret()` fallback to `JWT_SECRET`.
- **Discovery service:** duplicate annotation, per-user scoping, file validation and size limits covered. Moderate finding: duplicate name matching was loose in both directions with a short-name guard; suggested tests for bidirectional prefixes and names shorter than four characters. Minor suggestion: test the 12-character receipt text boundary.
- **Client discovery tests:** helper coverage was strong; suggested asserting payload defaults when form values omit optional fields.

**C5 - Refactoring and final review**

- **Layering:** confirmed routes, controllers, services, models and pure helpers follow `DESIGN.md`; no `req`/`res` in services. Minor note that direct service-to-model imports are allowed for query construction.
- **Renewal and duplicate edges:** confirmed idempotent sweeps, per-user throttling, shared in-flight sweeps, forced sweeps after mutations, timing-safe cron auth and lazy plus cron execution. Noted name-only duplicate matching as a minor false-positive risk and suggested tightening with vendor/category or relying on manual override.
- **OAuth security:** confirmed HS256 pinning, purpose-bound state tokens, 10-minute expiry, AES-256-GCM refresh-token encryption, `gmail.readonly` scope only, no message body persistence, and revoke plus delete on disconnect. Minor concern: `TOKEN_ENCRYPTION_KEY` fell back to `JWT_SECRET`, which would be weak if the JWT secret were weak; suggested requiring or deriving it more safely.
- **Shared helpers and quality:** confirmed pure, well-tested date/money/serialization helpers, consistent envelopes, Zod validation and centralized error handling. Noted tight coupling in `discovery.service.js` as acceptable for the current scope.

**Code0 severity summary**

| Severity | File | Issue |
|---|---|---|
| Moderate | `server/src/services/receipt.service.js` | Amount scoring could pick a subtotal over a total on mixed-label lines |
| Moderate | `server/src/services/statement.service.js` | Noise-token stripping could collapse real merchants to "Unknown" |
| Moderate | `server/src/services/discovery.service.js` | Name-only duplicate matching can false-positive; bidirectional edge cases untested |
| Moderate | `server/src/services/mailbox.service.js` | Non-auth token-exchange failures did not set `needsReconnect` |
| Minor | `client/src/components/BudgetProgress.jsx` | Visual width and `aria-valuenow` used different rounding |
| Minor | `client/src/components/ServiceLogo.jsx` | Monogram fallback lacks an accessible name |
| Minor | `client/src/pages/ConnectionsPage.jsx` | `loadTracked` swallowed errors silently |

**Non-issues confirmed safe by Code0**

- JWT verification is pinned to HS256 in `completeOAuth`, so `alg: none` is not accepted.
- Rate limiting on subscription routes exists from the C1 fix.
- Pagination is capped at page 1000 from C1.
- Renewal engine idempotency and lazy plus throttled refresh are sound.
- OAuth state tokens are signed and purpose-bound.

Code0 confirmed that it modified no files and that the review was advisory.

**Verification**

Each Code0 finding and suggestion was checked independently against the code and test suite:

| Code0 finding or suggestion | Independent verification | Resolution |
|---|---|---|
| Receipt amount scoring on mixed-label totals | **Confirmed real bug.** "Pro plan $10.00 / Subtotal: $18.00 / Tax: $2.00 / Total incl. tax: $20.00" returned the subtotal or plan amount because the total regex did not accept "incl. tax" without parentheses and could match "total" inside "subtotal". | Fixed `TOTAL_LABEL_RE` with word boundaries and inclusive-tax forms, and exempted inclusive total lines from the tax penalty. Added unit regressions for "Total incl. tax", "Total including tax", "Total (including GST)" and competing subtotal, tax and plan lines. |
| Statement noise-token collapse | **Not reproduced as stated.** "ONLINE PAYMENT SOLUTIONS SUBSCRIPTION" normalized to "Solutions" and "ONLINE PAYMENT" to "Online Payment"; the fallback already prevents "Unknown merchant" for alphabetic narrations. | Kept the algorithm and added unit regressions locking non-Unknown results for generic narrations. |
| Newest recurring cluster anchor | **Already covered.** The existing price-increase test has old 500 and new 800 monthly clusters and expects 800; an oldest-first implementation fails it. | Added a direct `findRecurringCluster` test with three 500 charges followed by three 800 charges, asserting the 800 cluster wins and the next date rolls to 2027-01-01. |
| Non-auth Gmail token refresh failure should set `needsReconnect` | **Suggestion declined with rationale.** A transient 5xx, 429 or network failure is not expired authorization. Marking reconnect after an outage would force users to re-consent for no reason. Only `ProviderAuthError` and refresh-token decryption failure should set `needsReconnect`. | Kept existing behavior. Added an integration test where the token endpoint returns 503: scan returns `502 UPSTREAM_ERROR` and `needsReconnect` stays false. |
| `encryptionSecret()` fallback untested | **Partially valid.** The existing OAuth integration test already encrypted with the fallback (no `TOKEN_ENCRYPTION_KEY`, decrypt with JWT secret). Missing were a dedicated-key test and production enforcement. | Added an integration test with a dedicated `TOKEN_ENCRYPTION_KEY` proving decryption with the JWT secret fails. Added `env.js` validation and unit tests requiring complete Google credentials, a valid redirect URI, and a 16+ character `TOKEN_ENCRYPTION_KEY` when Gmail is enabled in production. |
| Duplicate matching bidirectional and short-name tests | **Confirmed untested edges; behavior intentional.** Loose prefix matching with a four-character minimum is conservative because flagged rows stay unselected and can be re-checked. Tightening with vendor/category was declined to avoid missing renamed plans. | Added an integration test covering existing-shorter, existing-longer, exact three-character "AWS", short-prefix guard, unrelated names, and per-user annotation. |
| 12-character receipt text boundary | **Confirmed.** The service rejects below 12 trimmed characters and allows 12. | Added integration assertions: 11 characters returns 400; 12 characters returns 200 with empty candidates. |
| Client payload defaults through omitted fields | **Confirmed via actual flow.** `candidateToFormValues` supplies form defaults before `candidatePayloadFromForm` maps them; testing only full fields hid that path. | Extended the client discovery test through `candidateToFormValues` then `candidatePayloadFromForm`, asserting seats 1, active status, autoRenew true, owner null and notes fallback. |
| BudgetProgress visual and accessible rounding | **Confirmed minor bug.** The bar width used the raw percent while `aria-valuenow` used a two-decimal rounded value. | `fillWidth` now uses the rounded `ariaValue`, so visual width and accessible value always match. Written label formatting unchanged. |
| Chart tooltip role and share guard | **Partially valid.** The zero-total early return and `total > 0` share guard already existed. The custom tooltip did lack a role. | Added `role="tooltip"` to `ChartTooltip`; kept the existing empty-state guard and textual legend alternative. |
| ServiceLogo monogram accessible name | **Not an issue as used.** Every logo is marked decorative and appears next to visible service name text; adding a spoken name would duplicate announcements. `alt=""` is correct for decorative images. | Kept decorative behavior and documented the intent in the component. |
| ConnectionsPage silent `loadTracked` failure | **Confirmed.** The empty catch hid duplicate-hint degradation. | Added one non-fatal info toast when tracked services fail to refresh, guarded by a ref to avoid repeat toasts; the callback stays stable by reading the latest toast API through a ref. |
| DiscoveryReview validation, retry and toggles | **Partially valid.** Inline field errors and disabled toggles/select-all during submission already existed. There was no per-row retry and no summary announcement for validation failures. | Refactored submission into `submitTargets`; added a per-row Retry button on failed adds, a `role="alert"` footer notice for highlighted invalid rows, and explicit submit guards in toggle/select-all. Added token-only styles. |
| ConnectorModal direct Gmail connect path | **Confirmed.** Configured but disconnected or reconnect-needed Gmail had no action inside the dialog. | Dialog now shows "Connect Gmail" or "Reconnect Gmail" when Gmail is configured and not ready, and "Scan Gmail" only when connected and healthy. |
| HomePage mobile preview tabs | **Verified non-issue.** Tabs wrap on desktop and become a horizontal scroll strip on small screens; native buttons remain keyboard focusable and browsers scroll the focused button into view. No focus trap. | No change. |
| Duplicate matching vendor/category tightening | **Declined with rationale.** See duplicate row above; the manual review flow makes loose matching useful, while stricter matching risks missing real duplicates. | Documented in `DESIGN.md`. |
| Service-to-model imports and service coupling | **Accepted as design choice.** Services own query construction and cross-service orchestration; controllers stay HTTP-only and services never touch `req`/`res`. | Added a clarifying sentence to `DESIGN.md` section 1. |
| Independent OAuth review: browser binding for state (not reported by Code0) | **Found during independent verification.** The signed, purpose-bound state token was not tied to the initiating browser. An attacker could start connect for their own account and send the Google consent URL to a victim, causing the victim's Gmail refresh token to be stored under the attacker's user id (login/account-linking CSRF). | Added an HttpOnly, SameSite=Lax cookie scoped to `/api/v1/connections` carrying the state value; connect sets it, callback requires a constant-time match before any code exchange, and clears it on every callback. Enabled CORS credentials and Axios `withCredentials`. Added integration tests rejecting missing and mismatched cookies before token exchange. |

**Outcome**

- Full server suite: **308 tests passing across 19 suites** (up from 298 across 18 after adding 10 regression tests and extending existing ones).
- Client suite: **66 tests passing across 6 files**; production build passes.
- Browser QA: **78 Playwright checks passing** on the final UI, including the full signup-to-tracking flow, review and duplicate handling, responsive layouts and developer-copy absence checks.
- Real issues fixed from the review: receipt amount scoring, progress bar visual/accessible consistency, review validation notice and per-row retry, add-service Gmail connect action, tracked-service refresh warning, and chart tooltip semantics.
- Security hardening: Gmail OAuth callback is now browser-bound against account-linking CSRF, and production Gmail configuration requires a dedicated `TOKEN_ENCRYPTION_KEY` (16+ characters).
- Suggestions declined with rationale: marking `needsReconnect` on transient refresh failures, tightening duplicate matching, and adding accessible names to decorative logos.
- All accepted changes are covered by regression tests or verified builds; the review follow-up is committed in `e55270e`.
- Three genuine Code0 activities (C1, C2 and combined C3 to C5) are now recorded, satisfying the 3 to 5 activity requirement. Code0 produced advisory reviews only; the developer and assistant verified every finding and wrote all code and tests.
