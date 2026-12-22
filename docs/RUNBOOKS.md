# Runbooks

Operational procedures for production. Commands assume the repository root and production credentials in the
environment (never committed). See [ARCHITECTURE.md](ARCHITECTURE.md) for the moving parts.

## Services and where they run

One server runs the web app, the worker and Redis with Docker Compose behind Caddy (ADR-026). Everything else is
a managed service.

| Piece                 | Where                                                        | Deployed by                                   |
| --------------------- | ------------------------------------------------------------ | --------------------------------------------- |
| Web (Next.js)         | Server: `web` container (`Dockerfile`), behind Caddy (HTTPS) | `.github/workflows/deploy.yml`                |
| Worker (BullMQ)       | Server: `worker` container (`worker/Dockerfile`)             | `.github/workflows/deploy.yml`                |
| Redis                 | Server: `redis` container (AOF on a volume, not published)   | `deploy/compose.yml`                          |
| Database/Auth/Storage | Supabase project (Free plan to start)                        | Migrations: `deploy.yml` (`supabase db push`) |
| Email                 | Supabase Auth over Resend SMTP                               | Supabase dashboard (below)                    |
| Payments              | Paddle (webhook → `/api/paddle/webhook`)                     | Paddle dashboard                              |
| Errors                | Sentry (`SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`)              | —                                             |

On the server, `/opt/documax` holds `compose.yml`, `Caddyfile`, `remote-deploy.sh` (copied by every deploy),
`.env` (image tag and domain, written by every deploy) and `app.env` (runtime secrets, created once by the owner).

Health: `GET /api/health` → `200 {"status":"ok"}` when Supabase and Redis answer, `503` otherwise. The deploy job
checks it; point an uptime monitor at it too.

## First-time server setup

Once, in this order. Nothing here is committed; secrets go into GitHub or the server, never into chat or git.

1. **Server.** An Ubuntu 24.04 VPS with ≥ 4 GB RAM (2 GB works with the swap file and `REPORT_WORKERS=1`, but OCR
   and PDF rendering are tight). Note its public IPv4 address.
2. **DNS.** At the domain registrar: an `A` record for the domain (apex, `@`) → the server's IP. Optional: a `www`
   record, then enable the `www` block in `deploy/Caddyfile`.
3. **Deploy key.** On your computer: `ssh-keygen -t ed25519 -f documax-deploy -N "" -C github-deploy`.
4. **Bootstrap.** Copy `deploy/server-setup.sh` to the server and run it as root with the public key:
   `bash server-setup.sh "$(cat documax-deploy.pub)"`. It installs Docker, a firewall (SSH/HTTP/HTTPS), 2 GB swap,
   automatic security updates and a `deploy` user.
5. **Runtime settings.** As `deploy` on the server: copy `deploy/app.env.example` to `/opt/documax/app.env`, fill it
   in, `chmod 600 /opt/documax/app.env`.
6. **GitHub.** Repo → Settings → Environments → `production`:
   - **Secrets:** `SUPABASE_DB_URL` (Supabase → **Connect** → _Session pooler_ URI with the database password;
     percent-encode special characters), `DEPLOY_HOST` (server IP or domain), `DEPLOY_SSH_KEY` (contents of the
     private key file `documax-deploy`), `DEPLOY_KNOWN_HOSTS` (output of `ssh-keyscan -t ed25519 <server IP>`, checked
     against the server's own `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`), optional `SENTRY_AUTH_TOKEN`.
   - **Variables** (public values baked into the browser bundle; must match `app.env`): `NEXT_PUBLIC_APP_URL`
     (`https://<domain>`), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
     `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN`, `NEXT_PUBLIC_SENTRY_DSN`.
7. **Supabase dashboard.**
   - Authentication → URL Configuration: Site URL `https://<domain>`; redirect URLs `https://<domain>/**`.
   - Authentication → Emails → SMTP settings (Resend): host `smtp.resend.com`, port `465`, user `resend`, password = a
     Resend API key, sender `noreply@<domain>` on a domain verified in Resend (its DNS records added at the registrar).
   - Authentication → Rate limits: raise the email limit to suit (Resend Free sends 100/day).
8. **Paddle.** Production account approved, domain approved, then `npm run paddle:setup -- --production` (see
   "Paddle setup" below); the notification destination is `https://<domain>/api/paddle/webhook`.
9. **First deploy.** Actions → Deploy → _Run workflow_. Caddy gets the HTTPS certificate on the first request.

**On AWS (current host, 2026-12):** EC2 in `us-west-2` (same region as the Supabase project), Ubuntu 24.04
x86_64, `t3.medium`, 30 GB gp3, credit specification _Standard_ (no burst charges). Security group: SSH from the
admin's IP, HTTP/HTTPS from anywhere. An Elastic IP (allocate → associate with the instance, private IP left blank)
is the DNS `A` record target. The admin logs in as `ubuntu` with the EC2 key pair; GitHub deploys as `deploy` with
its own key. A monthly cost budget ($40, alerts at 50/80/100 % actual and 100 % forecast) watches spend; the account
runs on AWS credits — upgrade the plan or move servers before they run out (moving: set up the new server, copy
`app.env`, update `DEPLOY_HOST` + `DEPLOY_KNOWN_HOSTS`, deploy, repoint DNS).

Where the dashboard values are: Project URL → Project Settings → **Data API**; anon and service-role keys → Project
Settings → **API Keys** → _Legacy API Keys_ (the newer `sb_publishable_`/`sb_secret_` keys should work as drop-in
replacements but are untested here).

## Deploy

1. Merge to `main` with CI green (`.github/workflows/ci.yml`: checks + audit, integration, E2E, slow, Lighthouse,
   production image builds). Or run the Deploy workflow by hand on any branch.
2. `deploy.yml` applies migrations, builds and publishes `ghcr.io/<owner>/documax-{web,worker}:<sha>`, copies
   `deploy/compose.yml` + `Caddyfile` to the server, pulls the images, restarts and waits for `/api/health`.
3. Migrations are written to be backward compatible with the previous web/worker version (add columns before code
   uses them; drop only after code stopped using them), so the brief overlap during a restart is safe.
4. Check Sentry for new errors and one real upload → processed document.

Apply migrations from a computer instead (rare): `npx supabase db push --remote="<session pooler URI>"` — the URI
from the dashboard, typed into the terminal, never committed.

## Rollback

- **Web + worker:** Actions → Deploy → _Run workflow_ with `rollback_tag` = the previous good commit SHA. It skips
  migrations and builds and deploys those images. (On the server directly: `cd /opt/documax`, set `DOCUMAX_TAG` in
  `.env`, `docker compose up -d`.)
- **Database:** migrations are forward-only. Write a new migration that reverses the change and deploy it; for data
  loss use point-in-time recovery (below). Never edit an applied migration.
- Jobs are idempotent (status-checked in the database), so re-running or re-queuing after a rollback is safe.

## Rotate keys

Rotate on a schedule (90 days) and immediately after any suspected leak. Update the value where it's used (server
`app.env`, GitHub environment secrets/variables), redeploy (or `docker compose up -d` on the server for `app.env`
changes), then revoke the old one.

| Secret                                     | Where it's used             | How                                                                                                                                                                     |
| ------------------------------------------ | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_SERVICE_ROLE_KEY`                | `app.env` (worker, webhook) | Supabase → Project Settings → API Keys → roll (also rolls the anon key: update `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `app.env` and the GitHub variable in the same deploy) |
| `SUPABASE_DB_URL`                          | GitHub secret (migrations)  | Supabase → Database → reset password, then update the URI                                                                                                               |
| `PADDLE_API_KEY`                           | `app.env` (web)             | Paddle → Developer tools → Authentication → new API key → deploy → revoke old                                                                                           |
| `PADDLE_WEBHOOK_SECRET`                    | `app.env` (web)             | Paddle → Developer tools → Notifications → destination → rotate secret (both are accepted during the overlap)                                                           |
| `OPENROUTER_API_KEY` / `ANTHROPIC_API_KEY` | `app.env` (worker)          | provider console → create new key → deploy → delete old                                                                                                                 |
| `DEPLOY_SSH_KEY`                           | GitHub secret               | new key pair → add the public key to `/home/deploy/.ssh/authorized_keys` → update the secret → remove the old line                                                      |
| `SENTRY_DSN`                               | `app.env`, GitHub variable  | Sentry → Client Keys → new key → deploy → disable old                                                                                                                   |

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

## Demo workspaces

- "Try the demo" (`/demo`) creates a throwaway user + organization per visitor (ADR-028). Limits: 5 per IP per hour,
  100 active at once (`lib/demo/config.ts`), 12 documents of ≤ 10 MB each, 24 h lifetime.
- The worker's `demo-cleanup` job deletes expired ones every 15 minutes. To list them:
  `select id, name, demo_expires_at from organizations where demo_expires_at is not null order by 3;`
- To end one early, set its `demo_expires_at` to `now()` (service role / SQL editor); the next cleanup removes it.
  Never delete demo users by hand while their organization still exists.
- "The demo is very popular right now" means 100 demos are active: wait for cleanup, or raise `DEMO_MAX_ACTIVE`.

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
   Then, on the owner's machine: put the **live** `PADDLE_API_KEY` and `PADDLE_ENVIRONMENT=production` in the local
   copy of the server's `app.env`, run `npm run paddle:setup -- --app-url https://documax.online --production
--env-file <that app.env>` (fills the price ids, client token and webhook secret into it, leaving `.env.local` on
   the sandbox), copy the file to `/opt/documax/app.env` and recreate the web + worker containers. Then rebuild the
   web image (`NEXT_PUBLIC_PADDLE_CLIENT_TOKEN` is baked in at build time: update the GitHub `production` variable
   first).
   - Webhooks are accepted only from Paddle's published IPs in production (ADR-029). If deliveries start failing
     with 403 after an infrastructure change (a CDN or second proxy in front of Caddy), set
     `PADDLE_WEBHOOK_IP_CHECK=off` in `app.env`, recreate the web container, and fix the client-IP source.
   - Webhook and payment link must use the apex `https://documax.online`: `www` redirects, and Paddle does not follow
     redirects (subscription changes would silently never arrive). Setup run against a tunnel leaves the tunnel URL
     as the default payment link, so re-run it with the real domain afterwards.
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
