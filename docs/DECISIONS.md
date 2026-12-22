# Architecture Decision Records

Append new ADRs at the bottom. Never rewrite an accepted ADR — supersede it.

## ADR-001 — One product, two personas via `entity.kind`

**Status:** Accepted (2026-11-10)
Property managers and contractors are served equally. The core record is a generic `entity` with
`kind = property | job`; the org picks a mode at onboarding. All wording comes from `entityLabels(kind)`.
**Why:** one codebase covers property, bookkeeping, contractor and quote-engine use cases.

## ADR-002 — Next.js for request/response, separate Node worker for long jobs

**Status:** Accepted (2026-11-10)
No standalone Node API server. Server Actions + Route Handlers handle requests; a BullMQ worker (`worker/`) on
Railway/Fly handles OCR, AI, PDF rendering and ZIPs. Redis on Upstash.
_(Hosting superseded by ADR-026: web, worker and Redis share one server.)_
**Why:** serverless time/memory limits make OCR + Chromium impractical on Vercel; BullMQ is the Node-native
equivalent of Celery. Shared domain code lives in `lib/`.

## ADR-003 — Provider-agnostic AI via the Vercel AI SDK

**Status:** Accepted (2026-11-10)
`lib/ai/provider.ts` maps `AI_PROVIDER` + `AI_MODEL` to an AI SDK model. Default: Anthropic `claude-sonnet-5-5`.
Structured output validated by zod. **Why:** swap providers/models without code changes; compare accuracy/cost.
_Default model superseded by ADR-018 (open model via OpenRouter); the provider-agnostic design stands._

## ADR-004 — Playwright (not WeasyPrint) for PDFs

**Status:** Accepted (2026-11-10)
**Why:** the stack is Node-only; Chromium's print engine handles repeated table headers, `break-inside`, and
header/footer templates with page numbers; the worker image already ships Chromium.

## ADR-005 — Money as integer cents; AI never calculates

**Status:** Accepted (2026-11-10)
AI returns amounts as printed strings; `parseToCents` converts deterministically. All math is in `lib/calc` with
tests. **Why:** correctness and auditability of financial statements.

## ADR-006 — Isolation in the database (RLS) with an auto-discovering test suite

**Status:** Accepted (2026-11-10)
**Why:** app-level filtering alone is one forgotten `where` away from a breach; auto-discovery means new tables
can't silently skip isolation tests.

## ADR-007 — Miro-inspired design with free fonts

**Status:** Accepted (2026-11-10)
Layout and patterns mirror miro.com; fonts are Noto Sans (body) and Plus Jakarta Sans (display, stand-in for
Roobert PRO). Ink `#050038` instead of pure black. No Miro assets or copy. **Why:** strong, familiar UX without
licensing or trademark issues.

## ADR-008 — shadcn `base-nova` style + `cn` package

**Status:** Accepted (2026-11-10)
The shadcn CLI initialized with Base UI primitives and the `cn` package (instead of clsx + tailwind-merge). Kept as
generated; our code imports `cn` from `@/lib/utils` so it can be swapped in one place.

## ADR-009 — Reduced motion for scroll reveals is enforced in CSS, not by swapping elements

**Status:** Accepted (2026-11-11)
`Reveal` and `Stagger`/`StaggerItem` always render the same Motion element on server and client and carry a
`data-reveal` attribute; a `prefers-reduced-motion: reduce` rule in `app/globals.css` forces those elements to
`opacity: 1; transform: none`. Other wrappers (FadeSwap, HoverLift, Float) rely on `MotionConfig
reducedMotion="user"` since they never server-render hidden. **Why:** the server cannot know the user's preference.
The previous approach (`useReducedMotion()` → render a plain `div`) hydrated over the server's inline
`opacity: 0`, which React does not patch, so reduced-motion users saw blank sections. The CSS rule also works
before JS loads. Corollary: above-the-fold LCP content (hero/pricing headlines) is never wrapped in `Reveal`.

## ADR-010 — Invites are shareable one-time links (no email delivery yet)

**Status:** Accepted (2026-11-11)
Inviting a teammate creates an `invites` row (sha256 of a 192-bit token, 7-day expiry, never the owner role) and
shows the `/invite/{token}` link to the inviter to share. Accepting requires signing in with the invited email
(`accept_invite()` checks the JWT email). **Why:** transactional email needs a provider decision (Resend/Postmark/
SES) and DNS setup that don't belong in the tenancy phase. Sending the same link by email is an additive change
(Phase 11 hardening or earlier if needed); the token, hashing and accept path stay as they are.

## ADR-011 — Org and membership creation only through security-definer RPCs

**Status:** Accepted (2026-11-11)
`organizations` and `memberships` have no INSERT policy; end users create them only via `create_organization()`
and `accept_invite()`. Ownership invariants (only owners grant/revoke owner; at least one owner) are enforced by
the `guard_membership_change` trigger rather than in Server Actions. **Why:** an INSERT policy on memberships
would have to be clever enough to stop "add myself as owner of org X"; with no policy at all that class of bug
can't exist, and the trigger keeps the invariants true for every client (UI, API, SQL), not just our actions.

## ADR-012 — Document status changes only through status-checked functions

**Status:** Accepted (2026-11-12)
Users can UPDATE only `documents.entity_id` and `file_name` (column grants). `uploading → queued` and
`failed → queued` go through `confirm_document_upload()` / `retry_document()`; the worker moves documents with
`transition_document(org, doc, from[], to)` (service role only), which updates only if the current status is in
`from` and sets `app.actor_id` so the audit log names the worker. **Why:** the status machine and attempt counter
stay consistent whatever the client does, and duplicate or late jobs can't move a document backwards — the
idempotency the queue design requires is enforced in one place.

## ADR-013 — OCR every sparse page; binarize with Otsu, no normalize/deskew

**Status:** Accepted (2026-11-13)
DOCUMENT_PIPELINE.md first said "OCR sparse pages only if > 50% of pages are sparse", which contradicts the Phase 4
acceptance criterion "mixed PDFs OCR only sparse pages" (a 1-in-4 scanned page would be skipped). Now every sparse
page is OCR'd and text-layer pages never are. Preprocessing was chosen by measurement on the fixtures: `normalize()`
stretched JPEG noise on mostly-white scans into stripes (0/7 key strings); Otsu binarization of plain grayscale
found 7/7 on every scanned page and 8/8 on the phone photo. Deskew is not applied: the fixtures are tilted ~1° and
Tesseract handles that; revisit with real customer scans. **Update (2026-11-14):** page segmentation is
`SINGLE_BLOCK` (PSM 6), not automatic layout — on a small receipt, automatic layout silently dropped the TOTAL line
while reporting _higher_ confidence (93 vs 87); PSM 6 kept every line on every fixture and reads table rows left to
right. Found by the extraction eval, now a slow-test regression case. Note Tesseract's own confidence can be high on garbage
(95 with 0/7 key strings), so OCR quality is tested on content, not confidence.

## ADR-014 — HEIC/HEIF decoded with libheif-in-WASM (`heic-decode`)

**Status:** Accepted (2026-11-13)
Prebuilt sharp/libvips ships without the HEVC decoder (patent licensing), so it reads AVIF but not iPhone HEIC.
`heic-decode` (libheif compiled to WASM) decodes to RGBA, which sharp then handles. No native build step or system
libheif needed in the worker image. No HEIC fixture yet (none can be produced here without an HEVC encoder): the
path is unit-tested with a mocked decoder — add a real iPhone photo fixture when one is available.

## ADR-015 — Extraction: no sampling params, two-layer schema, refusal fallbacks

**Status:** Accepted (2026-11-14)
DOCUMENT_PIPELINE.md asked for temperature 0. Current Anthropic models reject sampling parameters (`temperature`,
`top_p`, `top_k`), and they reject forced tool use, so we send neither: the AI SDK uses the provider's native
structured output and the schema constrains the answer. The model fills a plain-typed `ModelExtraction`; strict
rules (ISO dates, currency codes, confidence range) are enforced afterwards by `InvoiceExtraction`, with retries
that feed the validation errors back. **Why:** a schema with formats/ranges can be rejected by a provider's
structured-output mode, and validating ourselves gives one behavior across providers (ADR-003). Anthropic requests
opt into server-side refusal fallbacks (`fallbacks: "default"`) so a declined request is re-run on a suitable model
inside the same call; a refusal that survives the fallback fails the document with a clear message.

## ADR-016 — Deterministic dev model (`AI_PROVIDER=mock`)

**Status:** Accepted (2026-11-14)
Local development and E2E run the full pipeline without an API key using a regex-based model built on the AI SDK's
mock class. It never claims more than 0.6 confidence (so its output always goes to review) and `extractionModel()`
refuses it when `NODE_ENV=production`. It is not a quality baseline: accuracy is measured only with real models via
`npm run eval:extraction`.

## ADR-017 — OpenRouter as an additional AI provider

**Status:** Accepted (2026-11-14)
`AI_PROVIDER=openrouter` (+ `OPENROUTER_API_KEY`, `AI_MODEL` = an OpenRouter id such as
`anthropic/claude-sonnet-5.5`) via `@openrouter/ai-sdk-provider`. **Why:** one key reaches Anthropic and other models,
so the extraction eval can compare models without code changes (ADR-003). Anthropic-only request options (refusal
fallbacks, effort) are not sent through OpenRouter. Before using it on real customer documents, review OpenRouter's
data-handling terms (documents pass through a third party); the default for production remains a direct provider.

## ADR-018 — Default extraction model: open-weight NVIDIA Nemotron 3.5 Super via OpenRouter, zero retention

**Status:** Accepted (2026-11-14) — supersedes ADR-003's default model
`AI_PROVIDER` now defaults to `openrouter` and the model to `nvidia/nemotron-3.5-super-vl` (open weights, 12B active
/ 120B MoE). Every request is routed only to hosts that neither collect nor retain prompts
(`provider: { data_collection: "deny", zdr: true }`) and that honor structured output (`require_parameters`).
Each provider has its own default model (`DEFAULT_MODELS` in `lib/ai/provider.ts`); `AI_MODEL` overrides.
**Why:** on the labeled fixtures it met the bar (two full runs 9/9 plus 4/4 of a third, ending on credit, with the
final prompt) at ≈ $0.002 per document (≈ $0.15 / $0.47 per M tokens) versus ≈ $0.02 for Anthropic Sonnet 5.5, and an
open model keeps the option to self-host. The owner chose the open model after an eval comparison was offered.
**Trade-offs:** 5–30 s per document (it reasons; ~4K output tokens), occasional schema retries; results vary
between runs, so changes to the prompt or model must be judged on repeated eval runs. Anthropic Sonnet 5.5 was not
measured (no credit) — it remains one setting away (`AI_PROVIDER=anthropic` or `AI_MODEL=anthropic/claude-sonnet-5.5`).

## ADR-019 — Review rules: reasons, decided records, live validation

**Status:** Accepted (2026-11-12)
Decisions made while building Phase 6 that the docs didn't fix:

- **Approving a record that still has errors needs a reason** (reject always does). Warnings never block. Errors are
  the cases where the numbers are probably wrong (missing field, total mismatch, duplicate), so an override must be
  explained in the audit trail. A clean record approves with one keystroke.
- **Decided records are frozen until reopened.** Corrections to an approved/rejected record are refused; `reopen`
  (also audited) puts it back in the queue. Reports built later (Phase 7+) can rely on approved data not drifting.
- **One database function per review step** (`review_record`) instead of client-side table updates: role check,
  per-field `review_actions`, confidence reset, issue replacement and document status change happen in one
  transaction, and clients have no update grant on `records`.
- **Live validation runs in the browser with server-provided context; the server re-validates on save** and its
  result is stored. Duplicate candidates are loaded for the stored values only (a duplicate introduced by an edit
  surfaces on save).
- **Line items are replaced as a set** on correction and recorded as one `line_items` review action (before/after
  arrays), rather than per-cell actions.
- **Clean records stay in the queue unless auto-approve is on** (off by default, an org setting). "Approve N clean
  items" is the fast path; it re-checks in the database that each record has no unresolved issues.
- **Preview page highlight is a text search**, since fields aren't traced to page coordinates: the preview opens on
  the page that prints the first flagged value (amounts with or without thousands separators), else page 1.
- **Worker writes show as "DocuMax"** in history and the audit log (`SYSTEM_ACTOR_ID`, `lib/audit/actors.ts`).

## ADR-020 — Postings: how approved records become statement figures

**Status:** Accepted (2026-11-12)
Every figure on a statement, the entity page, exports and summaries comes from one function,
`postRecord()` (`lib/calc/postings.ts`), which turns an approved record into per-entity net / tax / gross amounts.
Choices:

- **Dating and inclusion:** a record belongs to the period of its `issue_date`; only `approved` records count;
  records without a total or issue date are left out (they can only be approved with a reason).
- **Currencies are never mixed:** a statement is in the org's `default_currency`; records in other currencies are
  listed separately (count + total per currency), not converted. Conversion would need rates and a policy.
- **Fixed-amount splits keep the remainder at home** (the record's entity) rather than requiring amounts to add up
  exactly — "$200 to Unit B, the rest stays" is the common case. Percent splits must total exactly 100%.
- **Tax follows the money:** split in proportion to gross shares (record-level) or net shares (line-level), with
  largest-remainder rounding, so Σ net = total − tax, Σ tax = tax and Σ gross = total for every record, to the cent
  (property-tested). When the lines don't add up to the subtotal, the difference becomes its own posting instead of
  being dropped.
- **Record- or line-level, not both**, per record — combining them has no unambiguous meaning for fixed amounts.
- **Credit notes** printed with positive amounts post as negatives (fixed split amounts are entered as printed and
  take the same sign).
- **Time zone** (`organizations.timezone`, default UTC) only decides what "this month" is; issue dates are calendar
  dates. The field is added to the organization settings page with branding (Phase 8); until then it is UTC.

## ADR-021 — PDF reports: pagination in code, templates in code, worker-only report storage

**Status:** Accepted (2026-11-12)

- **Deterministic pagination.** Chromium can repeat table headers, but it can't print carried-forward subtotals or
  guarantee where rows break. Every report block and table row therefore has a fixed height (mm), long text is
  truncated to one line, and `pdf/layout.ts` assigns rows to pages. Each page shows "Brought forward" / "Carried
  forward" from `lib/calc` running totals. Render tests compare the PDF's page count with the layout and check every
  row appears exactly once. Trade-off: descriptions are truncated rather than wrapped.
- **Templates are code** (`pdf/templates`); the `report_templates` table in the original data model was not created.
  Per-org look = branding on `organizations` (logo, brand colour, footer text). A table can come back when
  organizations need their own templates.
- **Quotes show prices only.** Each cost line (net of tax) is marked up by the same rate, rounded per line, so the
  printed lines add up to the subtotal; tax is applied to the subtotal. Numbers are `Q-YYYY-NNNN`, per org and year,
  assigned in the database.
- **Only the worker writes the `reports` bucket**; branding is owners/admins only. A generated PDF can't be replaced
  through the API by a user.
- **ZIPs with `fflate`** (stored, not deflated: PDFs are already compressed) instead of `archiver` — in-memory,
  dependency-free, and readable in tests.
- **Batches finish exactly once:** each finished report recounts its batch in `report_batch_progress()` under a row
  lock; the call that completes the batch enqueues `batch-zip`.
- **No in-app preview route:** Next refuses `react-dom/server` in the app bundle, so template work uses
  `npm run pdf:preview` (HTML + real PDF from fixtures).

## ADR-022 — Exports and CSV imports

**Status:** Accepted (2026-11-12)

- **One CSV row = one record.** Line items are exported (own CSV / XLSX sheet) but not imported; spreadsheets of
  bills rarely carry them reliably. Imported records count 100% to their entity like any unsplit record.
- **Strict, explainable parsing:** dates must be ISO (`03/04/2026` is ambiguous between US and EU order); amounts
  go through `parseToCents` (no floats); categories and document types accept the code or the label; a property or
  job is matched by reference code, then exact name — a value that matches nothing is an error, not silently
  dropped. Any problem keeps the whole row out (never a partial record) and is listed in the error report.
- **Imported records are reviewed like extracted ones** (same `lib/validation`, same queue, audit actor = importer).
  "Approve on import" (reviewers only) approves only records without issues.
- **Formula injection:** CSV text cells starting with `= + - @`, tab or CR get a leading apostrophe; numeric
  columns are never escaped (a negative amount must stay a number) and the import strips the apostrophe again, so
  exports round-trip. XLSX writes strings as text, never formulas.
- **Plain, re-importable CSV:** money as `1260.57`, ISO dates, labels for enums, a UTF-8 BOM for Excel (stripped on
  import). Export headers are the import's default names, so an exported file maps itself.
- **Limits:** imports ≤ 5 MB / 5,000 rows (split larger files); exports are built in memory and capped at 20,000
  records per file — streaming can come later if needed. The last column mapping is stored on the organization
  (`organizations.import_mapping`) rather than in a separate table.

## ADR-023 — Billing: Stripe owns the subscription, Postgres enforces the limits

**Status:** Accepted (2026-11-12) — provider replaced by Paddle in ADR-025; the limits design below still holds

- **The plan changes only through the signed webhook.** Checkout and the portal are Stripe-hosted; our actions only
  create sessions. `subscriptions` mirrors Stripe (idempotent per event id, older events ignored), and
  `org_plan()` treats `active`, `trialing` and `past_due` as paid — Stripe's retries decide when a failed payment
  ends the plan; a deleted subscription means Free. Downgrades and cancellations are configured in the Stripe
  portal to apply at period end, so the plan simply follows Stripe's current price.
- **Caps live in two places on purpose:** `lib/billing/plans.ts` (UI, pricing page) and `plan_limits` (enforcement
  inside the database, where it can be atomic). A test fails if they drift.
- **Quota is taken when an upload starts,** atomically with the pending document (`create_document_upload`), and
  given back if the browser never finishes the upload. Processed documents count even if extraction fails later.
  Months follow the org's time zone.
- **Seats = members + open invites;** the limit is checked when an invite is created (a database trigger), so an
  accepted invite never needs a second check.
- **Releasing quota is not a user operation** (only `cancel_document_upload` and the service role can), otherwise
  a member could reset the counter.
- **Without Stripe configuration** the app runs on Free and billing actions say so; real billing needs
  `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, the four `STRIPE_PRICE_*` ids and a webhook endpoint for
  `checkout.session.completed`, `customer.subscription.*`, `invoice.payment_failed` and `invoice.paid`.
- Test orgs in the integration suite are created on Business (`createOrg(…, { plan })` opts into Free), so caps
  only matter in the tests about them.

## ADR-024 — Production hardening choices

**Status:** Accepted (2026-11-12)

- **CSP with `'unsafe-inline'` scripts** (`lib/security/headers.ts`): Next's inline bootstrap scripts would need
  per-request nonces, which disables static optimisation of marketing pages. Everything else is locked to this
  origin plus the Supabase project; `frame-ancestors 'none'`, `object-src 'none'`, HSTS in production. Revisit with
  nonces if third-party scripts are ever added.
- **Rate limiting on our own Redis** instead of Upstash Ratelimit's REST client: the same Redis serves BullMQ
  (Upstash in production), so no second client or vendor API is needed. Fixed windows; auth limited per hashed IP,
  everything else per user; fails open if Redis is down (the database still enforces quotas and roles).
- **Errors: Sentry, opt-in by DSN**, with PII scrubbed in `beforeSend` and no performance tracing. Logs stay
  JSON lines from a tiny logger rather than pino — the platforms collect stdout, and the logger never receives
  document text.
- **Dependency audit in CI with `audit-ci`** (production deps, high+critical). Allowlisted, with reasons: the four
  postcss advisories inside `next@15.5.x` (build-time processing of our own CSS; fixed in Next 16). Upgrading to
  Next 16 removes the allowlist.
- **Deployment:** superseded by ADR-026 (one server, Docker Compose, deployed by `.github/workflows/deploy.yml`).
- **Organization deletion** purges storage with the owner's own client (RLS-checked), then deletes the
  organization row; database cascades remove everything else. User-account deletion stays an operator task.
- **Legal pages are drafts** written from how the product works; they show a "pending legal review" notice until
  reviewed.
- **Security review fixes** (`20261121090000_security_fixes.sql`): direct `documents` inserts revoked (uploads must
  go through `create_document_upload`, which counts quota); invite updates limited to `role`, seat trigger also on
  updates that reopen an invite, and `accept_invite` re-checks seats; `safeNext` resolves the target like a browser
  and accepts it only on our origin (control characters and backslashes are rejected).

## ADR-025 — Paddle replaces Stripe; USD prices with currency estimates; one-month free trial

**Status:** Accepted (2026-11-27) — supersedes ADR-023's provider

**Context:** Stripe doesn't onboard Nigeria-based businesses, and the product sells to an international audience
first. Paystack was considered: it handles local African payments well, but USD settlement for Nigerian merchants is
a limited pilot and it leaves foreign sales tax/VAT to us.

- **Paddle Billing as merchant of record.** Paddle sells to the customer, charges in their local currency where it
  can, collects and remits VAT/sales tax worldwide, and pays out in USD (≈ 5% + $0.50 per payment). Integration is
  plain `fetch` + zod (`lib/billing/paddle.ts`) — four endpoints don't need an SDK.
- **Same shape as before:** the plan changes only through the signed webhook (`/api/paddle/webhook`,
  `Paddle-Signature` HMAC-SHA256 of `ts:body`, 5-minute replay window), idempotent per event id
  (`billing_events`), older events ignored. Checkout = a Paddle transaction tagged `custom_data.org_id`, opened by
  Paddle.js on `/app/checkout` (the account's default payment link). An existing subscription is changed in place
  (upgrade: prorated now; downgrade: credited on the next bill); payment method, invoices and cancellation are in
  Paddle's customer portal (cancellation at period end → `cancel_at_period_end`). `past_due` keeps the plan and
  flags the payment.
- **Provider-neutral columns** (`billing_customer_id`, `billing_subscription_id`). The customer id arrives with
  the webhook, so the owner-callable `set_stripe_customer()` is gone and users can't write subscriptions at all.
- **Prices in USD** (`lib/billing/plans.ts`): Pro $15/month, Business $45/month; yearly = 10 months (two months
  free). The pricing page and billing page show estimates in other currencies at today's rate
  (ExchangeRate-API's open endpoint, cached 6 hours, attribution shown; any failure → USD only). Conversion is integer
  math in `lib/calc/fx.ts`. Estimates are display only: Paddle decides the charged amount.
- **Free trial without a card:** the first organization a user creates gets Pro for one month — a `trialing`
  subscription row written by a trigger (`start_trial`), one per user ever (`trial_grants`). `org_plan()` honours a
  trial only until `current_period_end`, so it ends on its own with no scheduled job. Buying a plan replaces the row.
- **CSP** allows `https://cdn.paddle.com` (script/style) and `https://*.paddle.com` (frames, API, images).
- **Built without the Paddle docs reachable from the development sandbox:** endpoint shapes follow Paddle Billing's
  API as known at the time. Verify in Paddle's sandbox before going live (checklist in RUNBOOKS.md).

## ADR-026 — One server for web, worker and Redis

**Status:** Accepted (2026-12-05) — supersedes the hosting parts of ADR-002 and ADR-024

**Context:** launch on (almost) no fixed cost and pay more only as usage grows. Vercel + Railway/Fly + Upstash
meant three bills and three dashboards before the first customer, and the worker alone (Chromium + OCR) needs
≥ 1 GB RAM, which no free tier gives reliably.

- **One VPS runs everything but the database**, with Docker Compose (`deploy/compose.yml`): Caddy (automatic HTTPS),
  the Next.js standalone server (`Dockerfile`), the worker (`worker/Dockerfile`) and Redis (AOF, `noeviction`, not
  published). Supabase stays managed (Free plan to start). A 4 GB server costs a few dollars a month.
- **Images are built in GitHub Actions, not on the server**, pushed to GHCR tagged with the commit SHA, and pulled by
  the server over SSH (`deploy` user, key + pinned host key). Rollback = deploy an earlier SHA
  (`workflow_dispatch` input `rollback_tag`). CI builds both images on every push, so a broken Dockerfile shows up
  before a deploy.
- **`NEXT_PUBLIC_*` are build-time values** (inlined into the browser bundle and the CSP), so they're GitHub
  environment _variables_ passed as build args, and repeated in the server's `app.env` for server code. Secrets live
  only in GitHub environment secrets and `/opt/documax/app.env` (mode 600).
- **Migrations need only the database connection string** (`SUPABASE_DB_URL`, session pooler — IPv4, which GitHub
  runners need), not an account-wide Supabase access token.
- **Client IP for rate limiting** comes from `x-forwarded-for`, which Caddy overwrites with the real peer address
  (no trusted proxies configured). If a CDN is ever put in front, configure Caddy's `trusted_proxies` first.
- **Trade-offs:** one machine is a single point of failure, and deploys restart containers (a few seconds of 502s).
  Queued jobs survive restarts (Redis AOF; jobs are idempotent). Scale up by resizing the server; scale out by moving
  the worker to its own server (it only needs `REDIS_URL` reachable) or Redis to a managed service.

## ADR-027 — Refund policy: 14 days from the first payment

**Status:** Accepted (2026-12-05) — owner decision; replaces the first version (3 days from any purchase)

- A full refund if the customer asks within 14 days of their **first payment** for a paid plan
  (`REFUND_WINDOW_DAYS` in `content/legal.ts`, rendered at `/refunds`, linked from the footer, the pricing FAQ and the
  terms). The window counts from the first payment, not sign-up: the one-month free trial comes first.
- Renewals are refunded in full only if asked within 14 days and nobody in the organization has uploaded or
  processed a document since the renewal; otherwise customers cancel before the next renewal.
- Paddle, as merchant of record, issues refunds; we request them from the Paddle dashboard. Its buyer terms still
  apply on top of this policy.
- **Why 14:** Paddle's domain review expects a refund window of at least 14 days; the first 3-day version risked
  rejection. **Risk:** the renewal condition may still be questioned at review; if so, drop it (one paragraph).

## ADR-028 — "Try the demo": a private, throwaway workspace per visitor

**Status:** Accepted (2026-12-05) — owner decision

- **Each visitor gets their own workspace**, not a shared read-only account: `POST /demo/start` (same-origin only)
  creates a user on the reserved domain `demo.documax.test` (random password, no email sent), signs them in, creates
  an organization through the normal `create_organization()` RPC, marks it with `organizations.demo_expires_at`
  (24 h) and seeds entities plus approved history (`lib/demo/seed.ts`). The worker's `demo-seed` job renders five
  sample PDFs and runs them through the real pipeline, so every screen — review, splits, statements — works as it
  does for a customer. Two sample sets: property manager and contractor (`lib/demo/samples.ts`).
- **No AI cost:** documents of a demo organization are read by a scripted model (`lib/demo/model.ts`, the dev-model
  pattern) that recognises the samples and falls back to a text heuristic for the visitor's own uploads. Totals,
  checks and routing are still the real `lib/calc` and validation code, so the samples show clean reads and three
  kinds of issue (total mismatch, low confidence, no matching entity).
- **Guard rails in the database** (migration `20261205090000_demo.sql`): signed-in users can't set, change or clear
  `demo_expires_at` (only the service role can); invites are rejected; uploads are capped at 12 documents and 10 MB
  each. In the app: billing actions return "turned off in the demo"; at most 5 demos per IP per hour and 100 active
  demos in total.
- **Cleanup:** the `demo-cleanup` job runs every 15 minutes and deletes expired demo organizations (files in all four
  buckets, then the row — cascades remove the data — then the demo user if it has no other membership). "Create your
  free account" in the demo banner deletes the workspace immediately and goes to sign-up. Deletion only ever touches
  organizations with `demo_expires_at` set.
- **Trade-offs:** demo users and organizations are real rows, so they appear in counts and the audit log until
  cleaned up; dashboards that count customers should exclude `demo_expires_at is not null`. A visitor can't convert a
  demo into a real account — they sign up fresh.

## ADR-029 - Paddle webhooks: source-IP allowlist on top of signatures

**Status:** Accepted (2026-12-22) - Paddle go-live checklist

- `/api/paddle/webhook` accepts requests only from the addresses Paddle publishes at `GET /ips` (`data.ipv4_cidrs`,
  per environment), then verifies `Paddle-Signature` as before. The list is fetched and cached for an hour, never
  hard-coded (`lib/billing/paddle-ips.ts`); a stale list is used if a refresh fails, and with no list at all the route
  answers 503 so Paddle retries rather than drops the event. Other sources get 403.
- The caller's address is the right-most `X-Forwarded-For` entry: Caddy sets that header itself and ignores
  client-supplied values (no trusted proxies are configured). Putting another proxy or CDN in front of Caddy means
  revisiting this.
- `PADDLE_WEBHOOK_IP_CHECK`: `auto` (default) enforces it in production builds only, because local tunnels and tests
  have other source addresses; `on` / `off` force it.
- Paddle.js also receives `pwCustomer` (the organization's Paddle customer id, once one exists) for Paddle Retain.
