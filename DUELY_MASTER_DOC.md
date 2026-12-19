# Duely: Master Project Document

> SaaS & cloud subscription spend tracker for small teams, built on the MERN stack.
> This is the single source of truth for scope, design, build order, testing, Code0 usage and submission.

---

## 0. How to use this document

1. Read sections 1-4 once to lock the scope. Do not add features beyond section 3 until the MVP is fully working.
2. Follow section 12 (timeline) day by day. Tick the checklists.
3. Keep `docs/CODE0_LOG.md` updated **as you go** (section 9).
4. Section 14 is the checklist for the final README and submission email.
5. Section 13 lists questions you must be able to answer without looking at the code.
6. The frontend look and feel comes from the separate design file (`docs/DESIGN.md`). See section 5.2. Where it conflicts with this document on UI matters, **the design file wins**; this document wins on data, API and logic.

---

## 1. Problem statement

Small startups and agencies pay for 20-60 SaaS and cloud tools (hosting, CI, design, analytics, communication). Costs are tracked in spreadsheets, if at all. This causes:

- **Forgotten renewals:** yearly plans auto-renew with no warning.
- **Surprise totals:** nobody knows the true monthly burn, because yearly and monthly plans are mixed.
- **No budget control:** a category such as "Dev tools" quietly doubles.
- **Poor adoption of heavy tools:** enterprise spend-management platforms are too expensive and too complex for a 5-person team.

**Duely** is a lightweight, spreadsheet-friendly tracker. A team imports its existing sheet, then sees the real monthly spend, upcoming renewals and budget warnings in one dashboard.

### Target users
| Persona | Need |
|---|---|
| Founder / CTO of a 3-30 person startup | "What do we spend per month and what renews soon?" |
| Ops / finance person | Budgets per category, export for accounting |
| Freelancer / small agency | Track tool costs per client or category |

### Differentiators (say these in the README)
- Normalizes all billing cycles to a **monthly equivalent** so numbers are comparable.
- **CSV import** is a first-class feature, because that is how real teams would migrate.
- Idempotent **renewal alert job**, so alerts are never duplicated.
- Budget status computed server-side with aggregation pipelines.

---

## 2. Goals and non-goals

### Goals (MVP)
- Secure auth with per-user data isolation
- Full subscription CRUD with validation
- Dashboard analytics (totals, by category, upcoming renewals)
- Renewal alerts (cron) and budget warnings
- CSV import / export
- Automated tests on critical logic
- Clear documentation, deployed demo

### Non-goals (put these in "Known Limitations")
- Multi-currency conversion (single currency per account)
- Email / SMS / Slack notifications (in-app only)
- Team workspaces with roles
- Real billing-provider integrations (AWS, Stripe)
- OAuth login, password reset by email

---

## 3. Features and user workflows

### 3.1 MVP features
| # | Feature | Details |
|---|---|---|
| F1 | Auth | Register, login, logout, JWT-protected routes, `GET /me` |
| F2 | Subscription CRUD | Create, list (filter/sort/search/paginate), view, update, delete |
| F3 | Dashboard | Monthly total, yearly projection, spend by category, upcoming renewals (30 days), budget status |
| F4 | Renewal alerts | Daily cron creates notifications for renewals within N days; user can mark read |
| F5 | Budgets | Monthly limit per category; status `ok` / `warning` (>=80%) / `exceeded` (>100%) |
| F6 | CSV import | Upload, per-row validation, partial success report |
| F7 | CSV export | Download current subscriptions |

### 3.2 Stretch (only if everything above is tested)
- Seat utilization (`seats` vs `seatsUsed`) and wasted-spend estimate
- 6-month spend forecast
- Duplicate-tool detection (same category, similar name)

### 3.3 Core user workflows
1. **Onboard:** Register -> Login -> (empty dashboard) -> Import CSV *or* Add subscription.
2. **Daily check:** Login -> Dashboard -> see burn, upcoming renewals, warnings.
3. **Manage:** Subscriptions page -> filter by category/status -> edit or cancel a subscription.
4. **Control:** Budgets page -> set limit for "Dev tools" -> dashboard shows 85% warning.
5. **Alerts:** Bell icon -> see "Figma renews in 3 days" -> mark as read.

---

## 4. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Runtime | Node.js 20 LTS | Stable, required |
| API | Express 4 | Required |
| DB | MongoDB Atlas + Mongoose | Required; Mongoose gives schema validation |
| Validation | Zod | Same schemas reusable for CSV rows |
| Auth | `jsonwebtoken` + `bcryptjs` | Simple, explainable |
| Security | `helmet`, `cors`, `express-rate-limit` | Basic hardening |
| Jobs | `node-cron` | Daily renewal check |
| Dates | `date-fns` | Safe month arithmetic |
| CSV | `csv-parse`, `csv-stringify`, `multer` | Import / export |
| Tests | Jest + Supertest + `mongodb-memory-server` | No real DB needed for tests |
| Frontend | React 18 + Vite | Fast setup |
| Routing / HTTP | React Router, Axios | Standard |
| Charts | Recharts | Easy pie/bar charts |
| Styling | Decided by `docs/DESIGN.md` (Tailwind or CSS modules; don't mix) | Design file is the source of truth |
| Deploy | Render (API), Vercel (client), Atlas (DB) | Free tiers |

---

## 5. Architecture

```
┌────────────┐   HTTPS/JSON    ┌───────────────────────────────┐    ┌──────────────┐
│ React SPA  │ ──────────────▶ │ Express API                   │ ─▶ │ MongoDB Atlas│
│ (Vite)     │ ◀────────────── │ routes → controllers →        │ ◀─ │              │
└────────────┘   JWT in header │ services → models             │    └──────────────┘
                               │ middleware: auth, validate,   │
                               │ errorHandler, rateLimit       │
                               │ node-cron: renewal job        │
                               └───────────────────────────────┘
```

**Layering rule:** controllers handle HTTP only (parse request, send response). All business logic (normalization, analytics, FEFO-style rules, renewal checks) lives in `services/` so it can be unit-tested without HTTP.

### 5.1 Folder structure

```
duely/
├── README.md
├── docs/
│   ├── CODE0_LOG.md
│   ├── DESIGN.md              (frontend design spec, provided separately)
│   ├── screenshots/
│   └── api.md                  (optional endpoint reference)
├── server/
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── app.js              (express app, no listen: testable)
│       ├── server.js           (connect DB, start cron, listen)
│       ├── config/             (env.js, db.js)
│       ├── models/             (User.js, Subscription.js, Budget.js, Notification.js)
│       ├── schemas/            (zod: auth, subscription, budget, csvRow)
│       ├── routes/             (auth, subscriptions, analytics, budgets, notifications, import-export)
│       ├── controllers/
│       ├── services/
│       │   ├── subscriptionService.js
│       │   ├── analyticsService.js
│       │   ├── renewalService.js      (date logic + notification creation)
│       │   ├── budgetService.js
│       │   └── csvService.js
│       ├── middleware/         (auth.js, validate.js, errorHandler.js, notFound.js, upload.js)
│       ├── jobs/               (renewalJob.js)
│       ├── utils/              (AppError.js, asyncHandler.js, money.js, dates.js)
│       └── tests/              (unit/, integration/, setup.js)
└── client/
    ├── package.json
    ├── .env.example
    └── src/
        ├── main.jsx, App.jsx
        ├── api/                (axios instance + per-resource modules)
        ├── context/            (AuthContext.jsx)
        ├── hooks/              (useSubscriptions, useAnalytics, ...)
        ├── components/         (Navbar, SubscriptionForm, SubscriptionTable, SpendByCategoryChart,
        │                        RenewalList, BudgetProgress, NotificationBell, ProtectedRoute,
        │                        ConfirmDialog, Toast, EmptyState)
        ├── pages/              (Login, Register, Dashboard, Subscriptions, Budgets, ImportExport, NotFound)
        └── utils/              (format.js: currency/date)
```

### 5.2 Frontend design source of truth

The UI is built from a separate design document, `docs/DESIGN.md`, which is provided before frontend work starts. It is expected to define things like colors, typography, spacing, component styles, layout and page designs.

Rules:
- Commit `docs/DESIGN.md` to the repo on Day 0 so it is part of the submission and reviewers can see the UI was designed intentionally.
- Implement design tokens (colors, fonts, spacing, radii) **once**, as CSS variables or the Tailwind theme config, and have every component use them. No hard-coded hex values scattered through components.
- Build shared components first (Button, Input, Card, Badge, Modal, Toast), then pages from them.
- Pages and components listed in section 5.1 are the *functional* requirements. If the design file names or lays out screens differently, follow the design file for the visuals and keep the functionality from this document.
- If the design file is missing something the app needs (e.g. an empty state, an error state, a loading state, a budget warning badge), design it in the same style and note it in the README.
- Check responsive behavior and basic accessibility (contrast, labels, focus states) against the design file, and screenshot the final UI for the README.

---

## 6. Data model (Mongoose)

All collections include `timestamps: true`. Every document except `User` has `userId` (indexed) and every query **must** be scoped by it.

### 6.1 User
| Field | Type | Rules |
|---|---|---|
| name | String | required, 2-60 chars |
| email | String | required, unique, lowercase, valid |
| passwordHash | String | required, `select: false` |
| currency | String | enum `INR`, `USD`, `EUR`; default `INR` (display only) |
| alertDays | Number | default 7, min 1, max 60 |

### 6.2 Subscription
| Field | Type | Rules |
|---|---|---|
| userId | ObjectId | required, indexed |
| name | String | required, 1-80 |
| vendor | String | optional, <=80 |
| category | String | enum: `Cloud`, `Dev Tools`, `Design`, `Communication`, `Marketing`, `Analytics`, `Security`, `Other` |
| cost | Number | required, >= 0; **total cost per billing cycle**, not per seat |
| billingCycle | String | enum `monthly`, `quarterly`, `yearly` |
| nextRenewalDate | Date | required; stored as UTC midnight |
| seats | Number | integer >= 1, default 1 |
| status | String | enum `active`, `paused`, `cancelled`; default `active` |
| autoRenew | Boolean | default true |
| owner | String | optional (who in the team owns it) |
| notes | String | optional, <=500 |

**Indexes:** `{ userId: 1, status: 1, nextRenewalDate: 1 }`, `{ userId: 1, category: 1 }`.
**Virtual / helper:** `monthlyCost` = cost / (1 | 3 | 12).

### 6.3 Budget
| Field | Type | Rules |
|---|---|---|
| userId | ObjectId | required |
| category | String | same enum as Subscription |
| monthlyLimit | Number | required, > 0 |

**Unique index:** `{ userId: 1, category: 1 }`. One budget per category per user.

### 6.4 Notification
| Field | Type | Rules |
|---|---|---|
| userId | ObjectId | required, indexed |
| subscriptionId | ObjectId | ref Subscription |
| type | String | enum `renewal` |
| message | String | required |
| dueDate | Date | the renewal date this alert refers to |
| readAt | Date | null until read |

**Unique index:** `{ userId, subscriptionId, type, dueDate }`. This makes the cron job **idempotent**: running it twice a day never creates duplicates. Catch duplicate-key error code `11000` and ignore it.

---

## 7. Business rules (know these cold)

### 7.1 Monthly normalization
```
monthly   -> cost
quarterly -> cost / 3
yearly    -> cost / 12
```
Only `active` subscriptions count toward spend. Yearly projection = monthly total x 12. Round to 2 decimals **only at output**, never during summation.

### 7.2 Renewal date rolling
When `nextRenewalDate` is in the past and the subscription is `active` and `autoRenew` is true, the job rolls it forward by one cycle until it is in the future, using `date-fns` `addMonths`. This handles month-end correctly (Jan 31 + 1 month = Feb 28/29).
If `autoRenew` is false, the job sets status to `cancelled` after the date passes (decision: document it).

### 7.3 Upcoming renewals
Active subscriptions where `nextRenewalDate` is between **today (UTC start of day)** and **today + N days**, sorted ascending.

### 7.4 Budget status
```
ratio = categoryMonthlySpend / monthlyLimit
ratio < 0.8  -> ok
0.8-1.0      -> warning
> 1.0        -> exceeded
```

### 7.5 Dates and time zones
Store dates as UTC midnight. The client sends `YYYY-MM-DD` strings. The server parses them as UTC. Display on the client using the date string, not `new Date()` local conversion, to avoid off-by-one-day bugs. (This is a known bug source; write tests for it.)

---

## 8. API specification

Base URL: `/api/v1`. All responses are JSON. All protected routes need `Authorization: Bearer <token>`.

### 8.1 Response conventions
```json
// success
{ "success": true, "data": { ... }, "meta": { "page": 1, "limit": 10, "total": 42 } }
// error
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Invalid input", "details": [ { "field": "cost", "message": "Must be >= 0" } ] } }
```

### 8.2 Endpoints

| Method | Path | Auth | Purpose | Success | Common errors |
|---|---|---|---|---|---|
| POST | `/auth/register` | no | Create account | 201 | 400 validation, 409 email exists |
| POST | `/auth/login` | no | Get JWT | 200 | 400, 401 invalid credentials |
| GET | `/auth/me` | yes | Current user | 200 | 401 |
| PATCH | `/auth/me` | yes | Update name, currency, alertDays | 200 | 400 |
| GET | `/subscriptions` | yes | List; query: `page, limit, q, category, status, sort` | 200 | 400 |
| POST | `/subscriptions` | yes | Create | 201 | 400 |
| GET | `/subscriptions/:id` | yes | Get one | 200 | 400 bad id, 404 |
| PUT | `/subscriptions/:id` | yes | Update | 200 | 400, 404 |
| DELETE | `/subscriptions/:id` | yes | Delete | 204 | 404 |
| GET | `/analytics/summary` | yes | Monthly total, yearly projection, active count | 200 | |
| GET | `/analytics/by-category` | yes | Spend per category | 200 | |
| GET | `/analytics/upcoming?days=30` | yes | Upcoming renewals | 200 | 400 |
| GET | `/budgets` | yes | Budgets with live status | 200 | |
| PUT | `/budgets/:category` | yes | Upsert budget | 200 | 400 |
| DELETE | `/budgets/:category` | yes | Remove budget | 204 | 404 |
| GET | `/notifications` | yes | List (unread first) | 200 | |
| PATCH | `/notifications/:id/read` | yes | Mark read | 200 | 404 |
| POST | `/notifications/read-all` | yes | Mark all read | 200 | |
| POST | `/import/csv` | yes | Upload file (`multipart`, field `file`) | 200 | 400 bad file, 413 too large |
| GET | `/export/csv` | yes | Download CSV | 200 | |
| GET | `/health` | no | Liveness check | 200 | |

### 8.3 Key payloads

**Create subscription**
```json
{
  "name": "GitHub Team",
  "vendor": "GitHub",
  "category": "Dev Tools",
  "cost": 4200,
  "billingCycle": "monthly",
  "nextRenewalDate": "2027-01-15",
  "seats": 5,
  "owner": "Priya"
}
```

**CSV import response (partial success is allowed)**
```json
{
  "success": true,
  "data": {
    "totalRows": 30,
    "imported": 27,
    "failed": [
      { "row": 4, "errors": ["cost: Must be >= 0"] },
      { "row": 11, "errors": ["billingCycle: Invalid option"] }
    ]
  }
}
```

### 8.4 CSV format
Header row required: `name,vendor,category,cost,billingCycle,nextRenewalDate,seats,owner,status`
Limits: 1 MB, 500 rows. Reject non-CSV mimetypes. Unknown categories fall to `Other` **or** are rejected (pick one, document it, test it).

### 8.5 Spend-by-category aggregation (reference design)
```js
[
  { $match: { userId: new mongoose.Types.ObjectId(userId), status: 'active' } },
  { $addFields: {
      monthlyCost: { $switch: {
        branches: [
          { case: { $eq: ['$billingCycle', 'monthly'] },   then: '$cost' },
          { case: { $eq: ['$billingCycle', 'quarterly'] }, then: { $divide: ['$cost', 3] } },
          { case: { $eq: ['$billingCycle', 'yearly'] },    then: { $divide: ['$cost', 12] } }
        ],
        default: 0
  } } } },
  { $group: { _id: '$category', monthlySpend: { $sum: '$monthlyCost' }, count: { $sum: 1 } } },
  { $sort: { monthlySpend: -1 } }
]
```
**Gotcha:** `aggregate()` does **not** auto-cast strings to ObjectId like `find()` does. Cast `userId` manually. This is a classic bug and a great debugging story.

---

## 9. Code0 plan (the 15% "AI tool usage" criterion)

### 9.1 Reality check on the setup
- You code mainly with **opencode**. Code0 is a **VS Code extension**, and you plan to run it on the Copilot free tier. Check before Day 1 how Code0 authenticates or which model backs it, and confirm it works on your machine. Do this on Day 0 so there are no surprises on Day 2.
- Free tiers have limited monthly chat quota. **Don't waste Code0 requests on boilerplate.** Let opencode do scaffolding and use Code0 for the 5-6 *planned, high-value* tasks below, one focused session each.
- Both tools edit the same repo. Always **commit before switching tools**, and give Code0 work its own branch, so each Code0 change is visible in git history. That is your evidence.

### 9.2 Working rules
1. One Code0 task = one branch `code0/<task-name>` = one or more commits prefixed `code0:`.
2. Before asking: write down the task, the files involved and the expected result.
3. After Code0 answers: **read every line**, run it, test edge cases, and fix what is wrong.
4. Screenshot the Code0 panel (prompt + response) for each task. Save in `docs/screenshots/code0/`.
5. Fill the log entry (template in 9.4) **the same day**, not at the end.
6. If Code0 gives something wrong, **keep that in the log**. It shows independent verification.
7. Merge to `main` only after tests pass.

### 9.3 The planned Code0 activities

The brief lists: application understanding, component development, API creation, DB integration, debugging, refactoring, testing. These tasks cover the full range. Aim for the first five and treat the sixth as a buffer.

| # | When | Brief category | Task | Branch |
|---|---|---|---|---|
| C1 | End of Day 1 | Application understanding / review | Open the opencode-generated server in VS Code and ask Code0 to explain the auth flow and review the Subscription model and controller for security and validation gaps | `code0/review-auth-and-model` |
| C2 | Day 2 morning | API creation + DB integration | Design and implement the `analyticsService` aggregation pipelines (by-category, summary, upcoming) | `code0/analytics-pipeline` |
| C3 | Day 2 afternoon | Component development | Build the `SpendByCategoryChart` and `BudgetProgress` React components from the API response shapes | `code0/dashboard-components` |
| C4 | Day 2-3 (when it happens) | Debugging | Debug a real bug: renewal-date off-by-one, month-end rolling or the ObjectId cast in aggregation | `code0/fix-<bug>` |
| C5 | Day 3 morning | Testing | Generate Jest + Supertest tests for subscriptions and analytics; you then add edge cases | `code0/api-tests` |
| C6 | Day 3 (buffer) | Refactoring | Move leftover business logic from controllers into services | `code0/refactor-services` |

#### C1: Review and understanding
- **Give Code0:** the auth middleware, `authController`, `User` model, `Subscription` model.
- **Prompt idea:** "Explain step by step how a request to `GET /api/v1/subscriptions` is authenticated and authorized in this project. Then list security or validation weaknesses (missing user scoping, weak validation, error leaks, missing rate limiting)."
- **You verify:** try to reproduce each flagged issue (e.g. call `GET /subscriptions/:id` with another user's token). Decide which findings are real. Fix them.
- **Evidence:** list of findings accepted vs rejected.

#### C2: Aggregation pipelines
- **Give Code0:** the model + section 7.1 rules + desired response shape.
- **Prompt idea:** "Write a MongoDB aggregation pipeline (Mongoose `aggregate`) that returns monthly-normalized spend per category for one user's active subscriptions. Yearly = cost/12, quarterly = cost/3. Return `[{ category, monthlySpend, count }]` sorted descending."
- **You verify:** seed 6-8 hand-picked documents, compute the expected result **by hand**, compare. Check the ObjectId casting. Check empty-data behavior. Explain every stage out loud.
- **Evidence:** expected vs actual numbers.

#### C3: React components
- **Give Code0:** a sample JSON response of `/analytics/by-category` and `/budgets`, plus the relevant parts of `docs/DESIGN.md` (colors, typography, card style) so the components match the design system.
- **Prompt idea:** "Create a React component using Recharts that shows a donut chart of spend by category with a legend and an empty state. Props: `data: [{category, monthlySpend}]`, `currency`."
- **You verify:** test with empty array, one category, 8 categories, very long names, big numbers; check mobile width; check accessibility basics (labels, contrast); compare against `docs/DESIGN.md` and fix any mismatch yourself.
- **Evidence:** screenshots before/after your tweaks.

#### C4: Debugging
- **Trigger:** use it on a **real** bug. Likely candidates: date shows a day earlier in the UI, Jan 31 renews to Mar 3, aggregation returns an empty array because `userId` is a string.
- **Prompt idea:** paste the failing test or request, the relevant function and the observed vs expected output.
- **You verify:** write a failing test **first**, apply the fix, confirm the test passes, and confirm you can explain *why* the bug happened.
- **Don't plant fake bugs** just to log them. If no bug appears naturally, use the edge-case tests from section 11 to hunt for one.

#### C5: Tests
- **Give Code0:** `subscriptionService`, routes and test setup.
- **Prompt idea:** "Write Jest + Supertest integration tests for the subscriptions API using mongodb-memory-server: create, validation errors, list filters, update, delete, and access to another user's subscription returning 404."
- **You verify:** run them; **mutate the code on purpose** (e.g. remove the `userId` filter) and confirm tests fail; check that assertions are meaningful rather than only `expect(status).toBe(200)`. Add at least 3 tests yourself.
- **Evidence:** coverage output + list of tests you added.

### 9.4 Log template (`docs/CODE0_LOG.md`)

```markdown
## C<N>: <short title>
- **Date / branch / commits:**
- **Category:** (debugging / testing / DB integration / ...)
- **Context:** What I was building and why I needed help.
- **Prompt(s) given to Code0:** (paste or summarize)
- **What Code0 produced:** (short summary)
- **What was wrong / missing:** (be honest)
- **What I verified myself:** (manual tests, hand calculations, edge cases, reading the code)
- **What I changed:** 
- **Final outcome:** (what shipped, tests added, time saved or lesson learned)
- **Evidence:** screenshot paths, commit hashes
```

### 9.5 What goes in the README (section "AI Development Experience")
- 1 paragraph: your workflow (opencode for scaffolding and bulk coding; Code0 for review, pipelines, components, debugging, tests).
- A table of 3-5 tasks (task, how Code0 helped, what you verified, outcome) linking to the full log.
- A short "Lessons learned" paragraph, including one case where Code0 was wrong.
- Be upfront about using both tools. It is more credible and nothing here needs hiding.

---

## 10. Validation and error handling

### 10.1 Validation
- Zod schema per resource; `validate(schema)` middleware validates `body`, `query` and `params`.
- Mongoose schema validation is the second line of defense.
- Validate ObjectId params (`mongoose.isValidObjectId`) and return 400, not a CastError 500.
- Trim strings, lowercase emails, reject unknown fields (`.strict()`).

### 10.2 Error handling
- `AppError(statusCode, code, message, details)` custom class.
- `asyncHandler` wrapper so async controllers never crash the process.
- Central `errorHandler` maps: ZodError -> 400, Mongoose ValidationError -> 400, duplicate key `11000` -> 409, JsonWebTokenError / TokenExpiredError -> 401, unknown -> 500 with a generic message (no stack traces in production).
- `notFound` middleware for unknown routes.
- Graceful handling of `unhandledRejection` and DB disconnects (log and exit).

### 10.3 Security basics
- bcrypt cost 10-12; never return `passwordHash`.
- Same message for wrong email and wrong password ("Invalid credentials").
- `helmet`, CORS restricted to the client origin, `express-rate-limit` on `/auth/*`.
- JWT expiry 1-7 days; secret from env, never committed.
- Limit JSON body size and upload size.
- Every query scoped by `userId` (prevents IDOR).

---

## 11. Testing plan

### 11.1 Unit tests (pure logic, no DB)
- `toMonthly()` for each cycle, including decimals and zero cost
- Renewal rolling: Jan 31 + monthly, Feb 29 leap year, Dec -> Jan year wrap, date already in the future (no change), multiple missed cycles
- Budget status thresholds at 79.9%, 80%, 100%, 100.01%
- CSV row validation (good row, missing field, bad enum, negative cost, bad date)

### 11.2 Integration tests (Supertest + memory server)
| Area | Cases |
|---|---|
| Auth | register ok, duplicate email 409, weak password 400, login ok, wrong password 401, no token 401, expired/invalid token 401 |
| Subscriptions | create ok, missing fields 400, negative cost 400, list pagination/filter/search, get/update/delete own, **other user's id -> 404**, invalid id -> 400 |
| Analytics | summary with mixed cycles equals hand-computed value; cancelled/paused excluded; empty account returns zeros; by-category correctness; upcoming window boundaries |
| Budgets | upsert, duplicate category handled, status values |
| Notifications | job creates alerts, **running the job twice creates no duplicates**, mark read |
| CSV | valid file, partial failures report, wrong file type, empty file, too many rows |

### 11.3 Manual test script (record results in README)
1. Register -> login -> refresh page (still logged in) -> logout.
2. Add 5 subscriptions with different cycles; verify the dashboard total by calculator.
3. Edit a cost and confirm the dashboard updates.
4. Set a budget at 80% of a category's spend and confirm the warning.
5. Set a renewal date 2 days from now and run the job manually; confirm the bell shows it once.
6. Import a CSV with 2 bad rows; confirm the report.
7. Export CSV and re-import it (round trip).
8. Try accessing another user's subscription by URL.

### 11.4 Targets
At least 70% coverage on `services/` and `middleware/`. Don't chase 100%.

---

## 12. Timeline (72 hours)

Start the clock when you receive the email. Keep a buffer; submit with at least 6 hours to spare.

### Day 0 (30-60 min, before coding)
- [ ] Create GitHub repo (public), add `.gitignore`, MIT license, empty README
- [ ] Create Atlas free cluster + `.env.example`
- [ ] Install Code0, confirm it runs on the Copilot free tier; create `docs/CODE0_LOG.md`
- [ ] Commit this document as `docs/PROJECT_PLAN.md`
- [ ] Add the provided design file as `docs/DESIGN.md` and skim it fully before planning the frontend

### Day 1: Backend foundation
- [ ] Server skeleton: `app.js`/`server.js`, config, DB connect, health route, error handling
- [ ] Models: User, Subscription, Budget, Notification
- [ ] Auth: register/login/me, JWT middleware
- [ ] Subscription CRUD with Zod validation + user scoping
- [ ] Manual testing with Postman/Thunder Client
- [ ] **C1: Code0 review** (branch, log, merge fixes)
- [ ] Commit often with meaningful messages

### Day 2: Analytics and frontend
- [ ] **C2: analytics pipelines** + manual verification
- [ ] Budgets API + status computation
- [ ] Renewal service + cron job + notifications API
- [ ] Set up design tokens from `docs/DESIGN.md` and build the shared components first
- [ ] React app: auth context, protected routes, axios interceptor (401 -> logout)
- [ ] Pages: Login/Register, Subscriptions (table + form), Dashboard
- [ ] **C3: chart and budget components**
- [ ] Notification bell, Budgets page
- [ ] **C4: debug** whichever real bug has appeared

### Day 3: Quality, docs, deploy
- [ ] CSV import/export (backend + UI)
- [ ] **C5: tests**, then your own edge-case tests; fix bugs found
- [ ] (Buffer) **C6: refactor** if controllers are still fat
- [ ] Loading, empty and error states in the UI; responsive check
- [ ] Deploy API (Render) + client (Vercel); test the live URLs end-to-end
- [ ] Seed script with demo data and a demo account
- [ ] Screenshots (6-8) + 2-minute demo video (Loom or YouTube unlisted)
- [ ] Finish README, Known Limitations, Code0 section
- [ ] Final run through sections 13 and 14

### Cut order if you run out of time
1. Drop stretch features (already out of scope)
2. Drop CSV export
3. Simplify the budgets UI (keep the API)
4. Drop notification UI polish (keep cron + API)
**Never cut:** auth, CRUD, dashboard, tests, README, Code0 log.

---

## 13. "Can you explain it?" cheat sheet (5% + the AI warning)

Practice answering these aloud:

1. Walk me through what happens from clicking Login to seeing the dashboard.
2. How does your JWT middleware work? What if the token is expired or tampered with?
3. Why store `passwordHash` with `select: false`? Why bcrypt rather than SHA-256?
4. Why did you normalize everything to monthly? Why round only at the end?
5. Explain each stage of your by-category aggregation pipeline. Why must `userId` be cast?
6. How do you prevent one user from reading another user's data?
7. How is your cron job idempotent? What happens if the server restarts mid-run?
8. What happens on Jan 31 with a monthly subscription? Why `date-fns`?
9. How do you handle CSV rows that fail validation? Why partial success?
10. Why separate controllers and services? Show one function you moved and why.
11. What would break first at 100k subscriptions? (indexes, pagination, aggregation cost)
12. What did Code0 get wrong, and how did you catch it?
13. What would you build next, and what are the known limitations?

If you cannot answer one of these for a piece of code, **read and rewrite that code yourself** before submitting.

---

## 14. Submission

### 14.1 README outline (maps to the required 9 items)
1. **Project name and description** + live demo link + demo video link
2. **Features and functionality** (list + short GIF)
3. **Technologies used** (table)
4. **Architecture** (diagram from section 5 + folder tree + data model summary + API table)
5. **Setup and installation** (prerequisites, clone, `.env` values, install)
6. **Running the app** (server, client, tests, seed script, demo credentials)
7. **Screenshots / demo** (dashboard, subscriptions, budgets, import report, notifications)
8. **AI development experience** (workflow + lessons, section 9.5)
9. **3-5 Code0 tasks** (table linking to `docs/CODE0_LOG.md`)
10. Extras: **Testing** (how to run, coverage), **Known limitations**, **Future work**

### 14.2 Known limitations (starting list; edit honestly)
- Single currency per account, no conversion
- In-app alerts only; no email/push
- No team workspaces or roles
- JWT stored client-side (localStorage); httpOnly cookies would be more secure
- Cron runs inside the API process, so a free-tier host that sleeps may miss runs (mitigation: run the check on login/dashboard load as well)
- No password reset flow
- Aggregation computed on request, no caching

### 14.3 Final checklist
- [ ] Repo is **public**; no secrets in history (`.env` ignored; rotate anything leaked)
- [ ] `git log` shows steady commits, including `code0:` ones
- [ ] README complete; all links work
- [ ] UI matches `docs/DESIGN.md`; screenshots in README show the final design
- [ ] Live demo works from a fresh browser; demo account in README
- [ ] Tests pass with one command; instructions verified from a clean clone
- [ ] `docs/CODE0_LOG.md` has 3-5 complete entries with screenshots
- [ ] You can answer every question in section 13
- [ ] Email sent with repo link, demo link and video link, well before the deadline

### 14.4 Email template
```
Subject: Software Developer Intern - MERN Assessment Submission - <Your Name>

Hello,

Please find my submission for the practical assessment:

Project: Duely (SaaS spend tracker)
GitHub: <repo link>
Live demo: <frontend link>  (demo login: <email> / <password>)
Demo video: <link>

The README covers setup, architecture, testing, known limitations and the
Code0 tasks I used during development (details in docs/CODE0_LOG.md).

Thank you for the opportunity.
<Name>
```

---

## 15. Environment variables

**server/.env.example**
```
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>/duely
JWT_SECRET=change-me-to-a-long-random-string
JWT_EXPIRES_IN=7d
CLIENT_ORIGIN=http://localhost:5173
CRON_SCHEDULE=0 6 * * *
```

**client/.env.example**
```
VITE_API_URL=http://localhost:5000/api/v1
```

---

## 16. Working with opencode (suggested prompts and boundaries)

Use opencode for the bulk of the typing, but give it **tight, spec-driven tasks** from this document, not "build the whole app".

Good first prompts, in order:
1. "Scaffold the server folder per section 5.1 with Express, Mongoose, dotenv, helmet, cors; `app.js` exports the app, `server.js` listens. Add `/health`."
2. "Implement the four Mongoose models exactly as in section 6, with the listed indexes."
3. "Implement auth per section 8.2 with Zod validation, bcryptjs and JWT middleware, using `AppError`, `asyncHandler` and the central error handler from section 10."
4. "Implement Subscription CRUD per section 8.2 with filters, pagination and user scoping on every query."

Frontend prompts: always tell opencode to read `docs/DESIGN.md` first, e.g. "Read `docs/DESIGN.md`. Set up the design tokens and build the shared components (Button, Input, Card, Badge, Modal, Toast) exactly as specified, then build the Login and Register pages using them." Build the frontend in this order: tokens, shared components, layout/navbar, auth pages, Subscriptions, Dashboard, Budgets, Import/Export.

Rules for yourself:
- Read the diff after every generation before committing.
- Never paste secrets into prompts.
- If opencode produces something you cannot explain, ask it to explain, then simplify the code.
- Reserve the C1-C6 tasks for Code0 so the work is cleanly attributable.
