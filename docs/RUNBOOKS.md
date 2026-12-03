# Runbooks

Operational procedures for production. Commands assume the repository root and production credentials in the
environment (never committed). See [ARCHITECTURE.md](ARCHITECTURE.md) for the moving parts.

## Services and where they run

| Piece                 | Where                                           | Deployed by                                                    |
| --------------------- | ----------------------------------------------- | -------------------------------------------------------------- |
| Web (Next.js)         | Vercel                                          | Vercel Git integration — every push to `main`; previews on PRs |
| Worker (BullMQ)       | Railway or Fly.io, image from GHCR              | `.github/workflows/deploy.yml` → `WORKER_DEPLOY_HOOK`          |
| Database/Auth/Storage | Supabase project                                | Migrations: `deploy.yml` (`supabase db push`)                  |
| Redis                 | Upstash (TLS `rediss://` URL)                   | —                                                              |
| Payments              | Paddle (webhook → `/api/paddle/webhook`)        | Paddle dashboard                                               |
| Errors                | Sentry (`SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`) | —                                                              |

Health: `GET /api/health` → `200 {"status":"ok"}` when Supabase and Redis answer, `503` otherwise. Point the uptime
monitor at it.

## Deploy

1. Merge to `main` with CI green (`.github/workflows/ci.yml`: checks + audit, integration, E2E, slow, Lighthouse).
2. `deploy.yml` applies migrations first, then builds and publishes `ghcr.io/<owner>/documax-worker:<sha>` and calls
   the worker's deploy hook. Vercel deploys the web app from the same commit.
3. Migrations are written to be backward compatible with the previous web/worker version (add columns before code
   uses them; drop only after code stopped using them), so the order web/worker/DB doesn't matter for a minute.
4. Check `/api/health`, Sentry for new errors, and one real upload → processed document.

## Rollback

- **Web:** Vercel → Deployments → the previous production deployment → _Promote to production_ (instant).
- **Worker:** redeploy the previous image tag `ghcr.io/<owner>/documax-worker:<previous sha>` in Railway/Fly.
- **Database:** migrations are forward-only. Write a new migration that reverses the change and deploy it; for data
  loss use point-in-time recovery (below). Never edit an applied migration.
- Jobs are idempotent (status-checked in the database), so re-running or re-queuing after a rollback is safe.

## Rotate keys

Rotate on a schedule (90 days) and immediately after any suspected leak. Update the value in the platform's secret
store (Vercel env, Railway/Fly secrets, GitHub Actions secrets), redeploy, then revoke the old one.

| Secret                                     | Where it's used | How                                                                                                                        |
| ------------------------------------------ | --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_SERVICE_ROLE_KEY`                | worker, webhook | Supabase → Settings → API → roll keys (also rolls the anon key: update `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the same deploy) |
| `SUPABASE_DB_PASSWORD`                     | deploy workflow | Supabase → Database → reset password                                                                                       |
| `PADDLE_API_KEY`                           | web             | Paddle → Developer tools → Authentication → new API key → deploy → revoke old                                              |
| `PADDLE_WEBHOOK_SECRET`                    | web             | Paddle → Developer tools → Notifications → destination → rotate secret (both are accepted during the overlap)              |
| `OPENROUTER_API_KEY` / `ANTHROPIC_API_KEY` | worker          | provider console → create new key → deploy → delete old                                                                    |
| `REDIS_URL`                                | web, worker     | Upstash → reset password                                                                                                   |
| `SENTRY_DSN`                               | web, worker     | Sentry → Client Keys → new key → deploy → disable old                                                                      |

## Reprocess failed documents

- One document: its page → _Retry processing_ (members and up).
- Many: `npm run reprocess -- --org <org id> [--since YYYY-MM-DD] [--dry-run]` with production env. Each failed
  document moves back to `queued` (audited as the worker) and gets a new job. Look at the errors first
  (`--dry-run`): an AI provider outage or exhausted credit is fixed by the provider, an unreadable file is not.
- Report rendering: regenerate from the Reports page (a failed report shows its error).

## Backups and restore

- Supabase Pro plan: daily backups + point-in-time recovery (PITR). Verify monthly: restore the latest backup into a
  scratch project, run `npm run test:integration` against it (read-only checks) and compare row counts of
  `organizations`, `records`, `documents`.
- Storage objects are not in database backups: enable bucket versioning or a nightly copy (`supabase storage cp`)
  of `documents/` to cold storage.

## Data retention and deletion

- Owners delete an organization in _Organization → Delete organization_: every object under `{org_id}/` in all
  buckets, then all rows (cascade). Irreversible; cancel the Paddle subscription first (billing → Manage billing).
- Users leave organizations from _Team_; deleting a user account is done by an operator in Supabase Auth on request.
- Logs carry ids and counts only; Sentry events are scrubbed (`lib/observability/scrub.ts`).
- Signed URLs: uploads and previews 5 minutes, downloads 60 seconds (`createSignedUrl` calls).

## Performance

- Lighthouse budgets run in CI (`lighthouserc.json`: performance ≥ 0.9, TTI < 2.5 s on marketing pages).
- Hot-query indexes: `supabase/migrations/20261120090000_indexes.sql`. To check a slow query, run it with
  `EXPLAIN (ANALYZE, BUFFERS)` in the SQL editor and add a migration.
- Worker: `OCR_WORKERS` (CPU-bound, default 2) and `REPORT_WORKERS` (one Chromium, default 2) per process; scale by
  adding worker instances — BullMQ consumers share the queues.

## Incident checklist

1. `/api/health` and Sentry: which piece is failing?
2. Queue backlog: in Redis, `LLEN bull:process-document:wait` (and `render-report`, `import-csv`).
3. AI provider status / credit (extraction failures say so in the document's error).
4. Communicate in-app if users are affected; reprocess after the fix.

## Paddle setup (once per environment)

Start in the sandbox (`PADDLE_ENVIRONMENT=sandbox`, sandbox-vendors.paddle.com), then repeat in production.

1. **API key (dashboard):** Developer tools → Authentication → new API key → `PADDLE_API_KEY` (server only). Keys
   have scoped permissions; grant `product.write`, `price.write`, `client_token.write`, `checkout_settings.write`,
   `notification_setting.write` (setup) and `transaction.write`, `subscription.write`, `customer_portal_session.write`
   (the app). A missing permission shows up as HTTP 403.
2. **Everything else:** `npm run paddle:setup -- --app-url <https origin>` (add `--production` for the live account).
   Safe to re-run; prints ids only. It creates or finds:
   - product "DocuMax" (`tax_category: saas`) and the four USD prices derived from `lib/billing/plans.ts` (Pro
     $15/month, $150/year; Business $45/month, $450/year), each tagged `{"plan", "interval"}` →
     `PADDLE_PRICE_{PRO,BUSINESS}_{MONTHLY,YEARLY}`;
   - a client-side token → `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN`;
   - the **default payment link** `<app-url>/app/checkout` — Paddle refuses every transaction
     (`transaction_default_checkout_url_not_set`) until it is set; https only;
   - the notification destination `<app-url>/api/paddle/webhook` for the subscription events → `PADDLE_WEBHOOK_SECRET`.

   Locally the app URL must be a tunnel: run `cloudflared tunnel --url http://localhost:3000` yourself, then pass the
   `https://….trycloudflare.com` URL. Each quick tunnel has a new URL — re-run the script when it changes.

3. **Production only:** approve the domain under Paddle → Settings → Website approval (can't be done via the API).
4. **Verify end to end in the sandbox** — automated (`tests/e2e/paddle-sandbox.spec.ts`, verified 2026-12-03):
   serve the app on port 3000 with `NEXT_PUBLIC_APP_URL=<tunnel URL>` (a production build is fastest), then
   `PADDLE_E2E_URL=<tunnel URL> npx playwright test tests/e2e/paddle-sandbox.spec.ts`. It signs up a fresh owner and
   drives Paddle's real checkout with the test card (4242 4242 4242 4242, any future expiry, CVC 100): trial →
   Subscribe to Pro → webhook → monthly→yearly → Business → customer portal → cancel at period end ("Ends …").
   A failed renewal can be replayed with Paddle's simulator (`POST /simulations`, type `subscription_renewal`,
   `payment_outcome: failed`, the real `sub_…` in `entities`); sandbox destinations created by the script accept
   simulator traffic. Verified: `past_due` then `canceled` arrive and the org drops to Free.

Paddle behaviours learned live (all handled in code): no transaction can be created until a default payment link
exists; a per-transaction `checkout.url` must be on an approved domain even in the sandbox (we don't send one); a
`past_due` subscription can't change items (owner is sent to _Manage billing_); a billing-interval change only
accepts immediate proration (`prorated_immediately`).
