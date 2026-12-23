# DocuMax: System Design, Decisions and Build Notes

A single read for a developer joining the project: how DocuMax is put together, why it is built that way, and how it
got built, including what went wrong along the way. It summarises and links the detailed docs rather than replacing
them; when they disagree, the detailed doc (and the code) wins.

The full system diagram is in [system-design.mmd](system-design.mmd) (Mermaid; renders on GitHub, in VS Code with a
Mermaid extension, or with `npx @mermaid-js/mermaid-cli -i docs/system-design.mmd -o system-design.svg`).

**Contents**

1. [What DocuMax does](#1-what-documax-does)
2. [System design](#2-system-design)
3. [Architectural decisions and why](#3-architectural-decisions-and-why)
4. [How DocuMax was built](#4-how-documax-was-built)
5. [Challenges and how they were solved](#5-challenges-and-how-they-were-solved)
6. [Known limits and where it goes next](#6-known-limits-and-where-it-goes-next)

---

## 1. What DocuMax does

DocuMax is a multi-tenant SaaS for **property managers and home-service contractors**. A team uploads supplier
invoices and receipts (PDFs, scans, phone photos). DocuMax reads them (text layer, OCR, then an AI model that fills a
strict schema), checks the numbers with its own code, routes anything doubtful to a human review queue, and turns
approved data into branded, multi-page PDF cost statements, portfolio summaries and quotes, per property or job and
per period. Everything is scoped to an organization, every change is audited, and billing runs through Paddle.

The core loop:

```
upload → extract text (OCR when needed) → AI fills the schema → validate in code → review → approve
       → split costs across properties/jobs → statements, summaries, quotes (PDF) and exports (CSV/XLSX)
```

One product serves both audiences: the central record is an **entity** whose `kind` is `property` or `job`, chosen
per organization at onboarding. All wording comes from `entityLabels(kind)` ("Properties" vs "Jobs").

---

## 2. System design

### 2.1 Runtime components

| Component     | Technology                                              | Responsibility                                                                                         |
| ------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Edge          | Caddy                                                   | HTTPS (Let's Encrypt), reverse proxy, `www` → apex redirect, sets `X-Forwarded-For` itself             |
| Web           | Next.js 15 App Router, standalone build                 | Pages (Server Components), mutations (Server Actions), webhooks and downloads (Route Handlers)         |
| Worker        | Node + BullMQ, Playwright Chromium, tesseract.js, sharp | Everything slow: text extraction, OCR, AI extraction, validation, PDF rendering, ZIPs, CSV imports     |
| Queue         | Redis (AOF, `noeviction`)                               | BullMQ queues and rate-limit counters                                                                  |
| Database      | Supabase Postgres                                       | All business data; **row-level security on every table**; security-definer functions for state changes |
| Auth          | Supabase Auth (`@supabase/ssr`)                         | Email + password sign-up with confirmation, magic links, session cookies                               |
| Files         | Supabase Storage (private buckets)                      | `documents`, `reports`, `imports`, `branding`; every path starts with `{org_id}/`                      |
| Live updates  | Supabase Realtime                                       | Document and report status pushed to the browser, filtered by RLS                                      |
| AI            | Vercel AI SDK (provider-agnostic)                       | Default: open-weight model via OpenRouter with zero-retention routing                                  |
| Payments      | Paddle Billing (merchant of record)                     | Checkout (Paddle.js), customer portal, signed webhooks; tax collected and remitted by Paddle           |
| Email         | Resend (SMTP for Supabase Auth)                         | Branded confirmation and magic-link emails                                                             |
| Observability | Sentry (web + worker), JSON logs, `/api/health`         | Errors with PII scrubbed; no document text in logs                                                     |
| Delivery      | GitHub Actions → GHCR → one server over SSH             | CI on every push; deploys by commit SHA; migrations applied by the deploy workflow                     |

Web, worker, Redis and Caddy run on **one server** under Docker Compose; only the database, auth, storage and
realtime are managed (Supabase). See [ADR-026](DECISIONS.md#adr-026--one-server-for-web-worker-and-redis).

### 2.2 Code layout and the shared-code rule

```
app/          routes only: fetch data, compose components
components/   ui (shadcn primitives), brand, motion, marketing, app (shell + shared app pieces)
features/     per-domain modules: components/, actions.ts (Server Actions), queries.ts, schema.ts (zod)
content/      all copy and typed config (marketing text, labels, legal pages)
lib/          framework-agnostic domain code, imported by BOTH web and worker
  calc/         money, totals, allocations, postings: the only place arithmetic happens
  validation/   pure rule functions (duplicate, total mismatch, low confidence, …)
  pipeline/     OCR preprocessing, text extraction, mapping AI output to records
  ai/           provider selection, extraction schema, extraction call
  queue/        queue names, zod job payloads, enqueue()
  billing/      plans, Paddle client, webhook verification, IP allowlist
  supabase/     server / browser / admin (service-role) clients
pdf/          report templates (React → static HTML) rendered by the worker
worker/       BullMQ processors
supabase/     migrations, seed, auth email templates
```

`lib/` must not import from `app/`, `components/` or `features/`. That rule is what lets the worker reuse the exact
validation and money code the browser and server use, so a figure can't be computed two different ways.

### 2.3 Request paths

**Reading a page.** Browser → Caddy → Next middleware (refreshes the Supabase session cookie, gates `/app`) → a
Server Component that queries Postgres **as the signed-in user**. RLS decides what rows come back; the app never
adds its own `where org_id = …` as the security boundary. Each route has a `loading.tsx` skeleton so navigation shows
structure immediately while the server renders.

**Changing data.** A Server Action parses its input with zod, checks the user and their role in the active org,
then calls either a table operation (RLS applies) or a security-definer function for anything with invariants
(status changes, quota, invites, reviews). An audit trigger writes `audit_log` rows with before/after values; the
worker's writes are attributed to "DocuMax" via a session setting.

**Uploading and processing a document.**

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Next.js
  participant DB as Postgres
  participant S as Storage
  participant Q as Redis (BullMQ)
  participant K as Worker
  participant AI as AI provider
  B->>W: requestUpload(meta)
  W->>DB: create_document_upload() (quota + row, one transaction)
  W-->>B: signed upload URL
  B->>S: PUT {org_id}/documents/{id}/file
  B->>W: confirmUpload()
  W->>DB: confirm_document_upload() → queued
  W->>Q: enqueue process-document {orgId, documentId}
  Q->>K: job
  K->>S: download
  K->>K: text layer (unpdf) / OCR sparse pages (tesseract.js)
  K->>DB: save_document_pages() → analyzing
  K->>AI: structured output against the extraction schema
  K->>DB: save_extraction() → validating (record + line items)
  K->>K: lib/validation rules, lib/calc checks
  K->>DB: save_validation() → needs_review | ready
  DB-->>B: Realtime status updates at every step
```

**Generating reports.** A reviewer asks for a statement (or all statements for a month). `create_report()` /
`create_statement_batch()` insert rows and the action enqueues `render-report` jobs. The worker builds a view-model
from `lib/calc` (every figure), paginates it in code, renders React templates to HTML, prints with Chromium and
uploads to `{org_id}/reports/…`. For a batch, the report that finishes last (decided under a row lock) enqueues
`batch-zip`. Downloads go through a route that looks the row up with RLS and redirects to a 60-second signed URL.

**Billing.** Checkout opens Paddle.js on `/app/checkout` with a transaction tagged with the org id. The plan changes
**only** when Paddle's signed webhook arrives: source IP must be in Paddle's published list, the HMAC signature
must verify within a 5-minute window, the event id is recorded for idempotency, and older events are ignored. The
database function `org_plan()` derives the effective plan; limits are enforced in Postgres.

### 2.4 Queues

| Queue              | Payload                 | Does                                                                           |
| ------------------ | ----------------------- | ------------------------------------------------------------------------------ |
| `process-document` | `{ orgId, documentId }` | Extract → OCR → AI → validate → route                                          |
| `render-report`    | `{ orgId, reportId }`   | Render one PDF, upload, mark ready                                             |
| `batch-zip`        | `{ orgId, batchId }`    | Zip a finished batch of statements                                             |
| `import-csv`       | `{ orgId, importId }`   | Parse, validate, insert records, write an error report                         |
| `demo-seed`        | `{ orgId, kind }`       | Render sample PDFs into a new demo workspace and run them through the pipeline |
| `demo-cleanup`     | `{}`                    | Every 15 minutes: delete expired demo workspaces, files and users              |
| `health`           | `{ sentAt }`            | Liveness / `npm run queue:ping`                                                |

Payloads are zod schemas (`lib/queue/jobs.ts`) validated on enqueue and again in the worker. Jobs are idempotent:
they check the current status before acting (via `transition_document(from[], to)`), so retries and duplicate jobs
can't move anything backwards. Default: 3 attempts, exponential backoff.

### 2.5 Data model (overview)

| Domain               | Tables                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| Identity and tenancy | `organizations`, `profiles`, `memberships` (owner / admin / reviewer / member / viewer), `invites` |
| Entities             | `entities` (`kind` = the org's mode)                                                               |
| Documents            | `documents`, `document_pages`, `extractions`                                                       |
| Records and review   | `records`, `line_items`, `validation_issues`, `review_actions`                                     |
| Money distribution   | `allocations` (record- or line-level splits by percent or fixed amount)                            |
| Reporting            | `reports`, `report_batches`                                                                        |
| Imports              | `imports`                                                                                          |
| Billing and usage    | `subscriptions`, `usage_counters`, `plan_limits`, `billing_events`, `trial_grants`                 |
| Audit                | `audit_log`                                                                                        |

Two state machines matter most:

```mermaid
stateDiagram-v2
  [*] --> uploading
  uploading --> queued: confirm_document_upload()
  queued --> extracting
  extracting --> analyzing: pages saved
  analyzing --> validating: extraction saved
  validating --> needs_review: any issue
  validating --> ready: no issues
  extracting --> failed
  analyzing --> failed
  failed --> queued: retry_document()
```

Records move `needs_review → approved | rejected`, and back via an audited `reopen`. Reports move
`queued → rendering → ready | failed`. Details: [DATA_MODEL.md](DATA_MODEL.md).

### 2.6 Multi-tenancy and security

Isolation lives **in the database**; application checks are defence in depth.

- Every tenant table has `org_id`, RLS **enabled and forced**, and policies built on `is_org_member()` /
  `has_org_role()`. A trigger makes `org_id` immutable.
- Organizations and memberships have **no INSERT policy**: users create them only through `create_organization()`
  and `accept_invite()`. Ownership invariants (at least one owner; only owners grant owner) are a trigger.
- Users may update only specific columns (column grants); status changes, quota, reviews and invites go through
  security-definer functions that check role and current state.
- Storage objects live under `{org_id}/…` and storage policies check membership of that prefix. The `reports`
  bucket is writable only by the worker, so a generated PDF can't be replaced.
- The service-role client exists in one file, is used only by the worker, webhooks and tests, and goes through
  `forOrg(orgId)`, which adds the org filter and asserts every returned row's `org_id`.
- An **auto-discovering isolation suite** finds every table with an `org_id` column and tries cross-org select,
  insert, update, delete and org-moving updates as a real user. A new table without policies fails the suite.
- Edge and app hardening: CSP and security headers, rate limits on Redis (auth per hashed IP, everything else per
  user), zod at every boundary (env, forms, actions, jobs, AI output, CSV rows, webhooks), Paddle webhook IP
  allowlist plus signature, Sentry with PII scrubbing.

### 2.7 The document pipeline

1. **Text.** PDFs: the text layer per page (`unpdf`). A page with fewer than 40 characters is "sparse" and is
   rendered at 300 DPI and OCR'd; text pages never are. Images (including iPhone HEIC via WASM libheif) go straight
   to OCR. Preprocessing: EXIF rotate, flatten, grayscale, bounded upscale, Otsu binarisation; Tesseract in
   single-block mode.
2. **AI extraction.** Page text (with page markers) plus org context goes to the model, which fills a schema where
   every field is `{ value, confidence }` and **every amount is a string copied as printed**. A loose schema is sent
   to the provider; a strict one (ISO dates, currency codes, confidence range) is enforced afterwards, with up to two
   retries that feed the errors back.
3. **Mapping.** Amounts become integer cents through `parseToCents` (handles `1,234.56`, `1.234,56`, `(12.50)`,
   trailing minus, currency suffixes). Field confidence is the lower of the model's and the worst OCR page's. The
   entity hint is matched by code, then by fuzzy name/address similarity, with near-ties left unmatched.
4. **Validation.** Pure functions: duplicate file, duplicate invoice, missing required fields, subtotal + tax ≠ total,
   lines ≠ subtotal, quantity × price ≠ amount, low confidence, suspicious dates, no entity.
5. **Routing.** Any issue → review. A clean record goes to review too unless the org turned on auto-approve.

The model never computes anything. Accuracy is measured by `npm run eval:extraction` against labelled fixtures
(≥ 90% fully correct), never in CI. Details: [DOCUMENT_PIPELINE.md](DOCUMENT_PIPELINE.md).

### 2.8 Money, allocations and statements

- Money is **integer cents** everywhere (`lib/calc/money.ts`); no floats, no `toFixed` arithmetic.
- `postRecord()` is the single function that turns an approved record into per-entity net / tax / gross figures.
  Statements, entity pages, exports and summaries all read from it.
- Splits use **largest-remainder rounding**, so shares always sum exactly to the source amount. Property-based tests
  (`fast-check`) assert that every record reconciles to the cent; a golden-file test pins a full statement.
- Currencies are never mixed or converted on statements; other-currency records are listed separately.

### 2.9 PDF reports

Templates are React components rendered to static HTML and printed by Chromium (`page.pdf()`), with brand fonts
embedded as data URIs so output is identical offline. **Pagination is computed in code**: every row and block has a
fixed height in millimetres, tables are split into per-page chunks, and each page shows "brought forward" / "carried
forward" subtotals from `lib/calc` running totals. Render tests compare the PDF's page count with the layout and check
every row appears exactly once.

### 2.10 Billing and usage limits

- Paddle is the merchant of record: it charges the customer, handles VAT/sales tax worldwide and pays out.
- Prices: Free, Pro ($15/month), Business ($45/month), Enterprise (contact); yearly = 10 months.
- A one-month Pro trial without a card for each user's first organization (a trigger writes a `trialing` row; one
  trial per user ever). The trial ends by itself because `org_plan()` only honours it until the period end.
- Document quota is taken **atomically when an upload starts** (with the pending document row) and given back if the
  upload never completes. Seats = members + open invites, checked by a trigger when an invite is created.
- Plan caps exist in `lib/billing/plans.ts` (UI) and `plan_limits` (enforcement); an integration test fails if they
  drift.

### 2.11 Deployment and operations

```
push to secondary ─► CI: lint · typecheck · unit · integration (local Supabase + Redis) · E2E · slow (OCR + PDF)
                         · dependency audit · Lighthouse · both Docker images build
manual deploy  ─► apply migrations (supabase db push) ─► build + push web and worker images to GHCR (tag = SHA)
               ─► SSH to the server: pull, docker compose up, reload Caddy, health and public-page checks
rollback       ─► re-run deploy with an earlier image tag
```

`NEXT_PUBLIC_*` values are inlined at build time, so they are GitHub environment variables passed as build args;
secrets live only in GitHub environment secrets and the server's `app.env` (mode 600). Redis uses an append-only file,
so queued jobs survive restarts. Runbooks: [RUNBOOKS.md](RUNBOOKS.md).

### 2.12 Testing strategy

| Layer            | What it proves                                                                                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit (Vitest)    | Calculations (exhaustive + property-based), validation rules, schema parsing of recorded AI outputs, components                              |
| Integration      | RLS isolation for every tenant table, role matrix, Server Actions as real users, RPCs, quota races, webhook handling, worker jobs end to end |
| Slow             | Real Tesseract on scanned/photo fixtures; real Chromium PDFs at 1, 3, 60 and 150 lines                                                       |
| E2E (Playwright) | Sign up → organization → upload → review → approve → statement → download; demo; viewer read-only                                            |
| Eval             | Real-model extraction accuracy on labelled fixtures (manual; costs money)                                                                    |

No test calls a real AI model or Paddle; AI responses are recorded fixtures, Paddle events are signed fixtures.

---

## 3. Architectural decisions and why

Every decision is recorded as an ADR in [DECISIONS.md](DECISIONS.md) (accepted ADRs are never rewritten, only
superseded). The ones that shape the system:

### Product and domain

- **One product, two personas through `entity.kind` (ADR-001).** Property managers and contractors need the same
  pipeline with different nouns. A generic entity plus `entityLabels()` gives one codebase instead of two products.
- **Money as integer cents; the AI never calculates (ADR-005).** Financial statements must reconcile to the cent and
  be explainable. Models round, hallucinate totals and are non-deterministic; code is none of those. The model only
  transcribes; `lib/calc` computes, with tests.
- **Postings as the single source of figures (ADR-020).** Every number on every screen and PDF comes from one
  function, so a statement, an entity page and an export can't disagree.

### Architecture

- **Next.js for request/response, a separate worker for long jobs (ADR-002, ADR-026).** OCR and Chromium need
  memory and minutes, which serverless functions don't give. BullMQ is the Node-native job queue, and the worker
  shares `lib/` with the web app. There is no separate API server: Server Actions and Route Handlers cover it.
- **Isolation in the database (ADR-006, ADR-011, ADR-012).** Application-level filtering is one forgotten `where`
  away from a breach. RLS makes the database refuse cross-tenant access for every client (the UI, scripts, a future
  API). Creating orgs and memberships only through functions, and changing document status only through
  status-checked functions, removes whole classes of bugs instead of guarding against them.
- **Provider-agnostic AI (ADR-003, ADR-017, ADR-018).** Models change monthly. The provider and model are
  environment settings; the eval decides. The default is an open-weight model through OpenRouter, routed only to
  hosts that neither collect nor retain prompts: it met the accuracy bar at roughly a tenth of the cost of the
  next option, and an open model can be self-hosted later.
- **Two-layer extraction schema, no sampling parameters (ADR-015).** Providers reject strict formats or sampling
  parameters in different ways; sending a plain schema and validating strictly ourselves gives one behaviour across
  providers.
- **Playwright for PDFs, pagination in code (ADR-004, ADR-021).** The stack is Node-only and Chromium prints well,
  but no print engine can produce carried-forward subtotals or guarantee row breaks. Fixed row heights and code-side
  pagination make reports deterministic and testable; the trade-off is truncating long descriptions.

### Commercial and operational

- **Paddle as merchant of record (ADR-025).** Stripe wasn't available for the business's country, and selling
  internationally means VAT and sales tax in many jurisdictions. A merchant of record takes that on for about 5%.
  The integration stays small (plain `fetch` + zod) and the plan changes only through the signed webhook.
- **Limits enforced in Postgres (ADR-023).** Quota and seats are checked inside the transaction that creates the
  document or invite, so concurrent uploads can't overshoot a cap.
- **One server for web, worker and Redis (ADR-026).** Launching on Vercel + a worker host + managed Redis meant three
  bills before the first customer, and the worker needs more memory than free tiers give. One small VPS with Docker
  Compose costs a few dollars a month; the documented scale-out path is moving the worker or Redis off the box.
- **A private throwaway workspace per demo visitor (ADR-028).** A shared read-only demo can't show uploading,
  reviewing or splitting. Each visitor gets a real organization that expires in 24 hours, with a scripted model so
  demos cost nothing in AI fees, and database guard rails so demos can't invite, pay or extend themselves.
- **Webhook IP allowlist on top of signatures (ADR-029).** Defence in depth for the endpoint that changes plans,
  using Paddle's published list rather than hard-coded addresses.

### UI

- **Miro-inspired layout, free fonts, design tokens only (ADR-007, ADR-008).** A familiar, friendly look without
  licensing problems; tokens in `app/globals.css` and `cva` variants keep it consistent.
- **Reduced motion enforced in CSS (ADR-009).** The server can't know the user's preference, so swapping elements in
  React caused blank sections after hydration; a CSS rule works before JavaScript loads.

---

## 4. How DocuMax was built

### Docs and phases first

Before application code, I wrote the product and engineering docs: requirements and personas (`PRD.md`), the
architecture, data model, tenancy model, pipeline, design system, conventions and testing strategy, plus
`AGENTS.md`, a one-page contributor contract listing the non-negotiables (RLS everywhere, integer cents, the AI
never calculates, zod at every boundary, audited mutations, design tokens, tests as part of done).

The work was then split into twelve phases ([ROADMAP.md](ROADMAP.md)), each with its own file: goal, scope,
acceptance criteria, required tests and a Definition of Done. The order followed the dependency chain:

```
0 foundation → 1 design system + marketing ─┐
             → 2 auth, orgs, roles, tenancy ─┴→ 3 entities + uploads → 4 text + OCR → 5 AI extraction
             → 6 validation, review, audit → 7 calculations + allocations → 8 PDF reports
             → 9 exports + imports → 10 billing + limits → 11 hardening + launch
```

Tenancy came before any business data on purpose: every later table was born with RLS and was automatically picked
up by the isolation suite. `lib/calc` (pure functions) could be built early and in isolation.

### Working rules that kept it consistent

- **Decide once, write it down.** Any deviation from the docs became an ADR in the same change, and the affected doc
  was updated with it. Twenty-nine ADRs later, the "why" behind every odd-looking choice is one search away.
- **Pure core, thin edges.** Calculations, validation, mapping and pagination are pure functions with exhaustive
  tests; routes, actions and processors are thin wrappers that parse input, call the core and persist.
- **Database as the last line of defence.** If a rule matters (who can change what, quota, status transitions), it
  lives in a constraint, trigger, policy or security-definer function, so it holds no matter which client calls.
- **Componentise.** Pages compose components; copy lives in `content/`; variants use `cva`; loading states,
  skeletons and pending buttons are shared components rather than per-page markup.
- **Fixtures over live services.** Synthetic invoices, scans and phone photos are generated by a script; AI outputs
  are recorded; Paddle events are signed fixtures. CI never depends on a paid API.
- **A handoff log.** [HANDOFF.md](HANDOFF.md) records each working session: what changed, test results, what's left.
  Picking work back up never starts from memory.

### Day-to-day workflow

Local stack: `npx supabase start` (Postgres, Auth, Storage, Realtime in Docker), `docker compose up -d redis`,
`npm run dev` and `npm run worker:dev`. `AI_PROVIDER=mock` runs the whole pipeline without an API key. After a
migration: `npm run db:reset` and `npm run db:types` (generated TypeScript types for every table and function).
`npm run check` (lint, typecheck, unit) before every commit; integration, E2E and slow suites before anything
touching the database, worker or PDFs; CI runs them all again. Production is verified after each deploy with
Playwright scripts that create a throwaway confirmed user, exercise the change in a real browser and delete everything
they created.

---

## 5. Challenges and how they were solved

### Product correctness

- **Rounding when splitting costs.** Splitting $100.00 three ways, plus tax, plus line-level splits, has to add up
  exactly on every statement. Solved with largest-remainder rounding at every split and property-based tests
  asserting that net + tax = gross for every record, to the cent, across random inputs.
- **Reports that paginate predictably.** Chromium repeats table headers but can't print running subtotals or promise
  where rows break. Moving pagination into code (fixed row heights, per-page sections, carried/brought forward totals)
  made a 150-line statement render the same way every time, and testable by page count.
- **Trusting AI output.** Models return confident wrong answers. The design treats the model as a transcriber:
  amounts as strings, a strict schema enforced by us, per-field confidence capped by OCR quality, and code-side checks
  (totals, line math, duplicates) that send anything doubtful to a human.

### OCR and extraction

- **Image preprocessing made OCR worse.** The obvious `normalize()` step stretched JPEG noise on white scans into
  stripes (0 of 7 key strings found). Measuring on fixtures led to plain grayscale plus Otsu binarisation (7 of 7).
- **Higher confidence, missing data.** Tesseract's automatic layout dropped a receipt's TOTAL line while reporting a
  higher confidence than the mode that kept it. Switching to single-block mode fixed it; the lesson, now in the tests,
  is to assert OCR on content, never on confidence.
- **iPhone photos.** Prebuilt `sharp` can't decode HEIC (the HEVC codec isn't bundled for licensing reasons). A WASM
  build of libheif decodes it without native dependencies in the worker image.
- **Providers disagree on structured output.** Some reject sampling parameters, some reject forced tool calls, some
  reject strict JSON-schema formats. The two-layer schema (plain for the provider, strict for us, with error-feedback
  retries) made extraction behave the same on every provider.
- **Choosing a model on evidence.** An eval harness over labelled fixtures compared models; the open-weight default
  met the bar at about $0.002 per document. Results vary between runs, so changes are judged on repeated runs.

### Data and concurrency

- **Quota races.** Checking "used < cap" in application code lets two parallel uploads both pass. Quota is taken in
  the same database transaction that creates the pending document, and released if the upload never finishes.
- **Late or duplicate jobs.** A retried job could move a document backwards. `transition_document(from[], to)` only
  updates when the current status is one of the expected ones, so idempotency is enforced in one place.
- **Realtime that "didn't work".** Channels joined before the auth token was set received nothing (RLS filtered every
  event), and changes made while a channel was joining were missed. The client now sets the token first, re-fetches
  once subscribed, and merges snapshots by `updated_at`.
- **A database bug found in production checks.** Organization slugs were cut to 48 characters after slugifying, so a
  name whose slug had a hyphen at that position produced a slug ending in `-`, which the format check rejected. Fixed
  by trimming after the cut, with a regression test against a real database.

### Shipping and operating

- **Payment provider availability.** Stripe wasn't an option for the business's location; local processors left
  international tax to us. Switching to Paddle (merchant of record) was possible cleanly because billing had been
  designed around "the webhook is the only thing that changes the plan", so only the provider adapter changed.
- **Cost before revenue.** Three hosted services would bill before the first customer; the worker alone needs more
  memory than free tiers provide. One VPS with Docker Compose, images built in CI and pulled by SHA, kept costs to a
  few dollars a month with a one-command rollback.
- **First production deploy surprises.** Every page redirected to the login page; the cause was the image's working
  directory being `/app`, and moving it to `/srv/documax` fixed it. Email confirmation redirected to the container's
  `0.0.0.0` address; redirects became relative. A server environment value held an inline comment instead of the AI
  model id, so every document failed until the value was corrected. The deploy now checks public pages after every
  roll-out, and production is exercised end to end after each change.
- **Billing configuration drift.** Sandbox checkout failed because its default payment link still pointed at an
  expired tunnel, and webhooks pointed at `www`, which redirects (webhooks don't follow redirects). Both were found by
  driving a real checkout end to end, then fixed through the API. The live go-live test used a one-off 100% discount
  to run checkout, upgrade, cancel-at-period-end and immediate cancel against real Paddle without moving money.
- **Dependency updates that pass tests but break builds.** Pinning a patched `unzipper` (a high-severity advisory)
  passed every test but broke the production build: the new version contains an optional `require` of an AWS SDK
  package that the bundler tried to resolve. Loading `exceljs` from `node_modules` instead of bundling it fixed it.
  Lesson: run a production build for any dependency change, not just the test suites.
- **A development machine that fought back.** On Windows, CRLF checkouts failed the formatter on 436 files
  (`.gitattributes` with `eol=lf`); masked keys copied from a CLI status command broke every Supabase call (the env
  schema now rejects them by name); test workers timed out on a 2-core laptop (fewer workers locally). And once,
  integration tests were pointed at the cloud database by an environment variable; the test setup now refuses any
  non-local database URL.
- **Small-screen overflow.** A visually-hidden table header inside a horizontally scrolling wrapper made the review
  page 573 px wide on phones. The absolutely-positioned element escaped its wrapper; adding `position: relative` to
  scroll wrappers fixed it everywhere.
- **Accessibility versus server rendering.** Reduced-motion users saw blank sections because React doesn't patch
  server-rendered inline styles on hydration. Enforcing reduced motion in CSS fixed it and works before JavaScript.

---

## 6. Known limits and where it goes next

- **Single server:** one point of failure and a few seconds of 502s per deploy. Scale up by resizing; scale out by
  moving the worker (it only needs Redis and Supabase) or using managed Redis.
- **Fields aren't traced to page coordinates,** so the review preview highlights by text search rather than boxes.
- **Statements don't convert currencies;** other-currency records are listed separately.
- **Exports are built in memory** (capped at 20,000 records per file); streaming can come later.
- **Next.js 15 bundles an older PostCSS** with allowlisted advisories (build-time only); upgrading to Next 16 removes
  the allowlist.
- **Report templates are code,** not per-organization templates; per-org branding (logo, colour, footer) covers the
  current need.
