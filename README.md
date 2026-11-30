# DocuMax

AI document processing for property managers and home-service contractors: upload supplier invoices and receipts,
get checked structured data, review it, and produce polished monthly cost statements per property or job.

> Contributors and AI agents: start with [AGENTS.md](AGENTS.md) and [docs/ROADMAP.md](docs/ROADMAP.md).

## Prerequisites

- Node.js ≥ 22
- Docker Desktop (for Redis and local Supabase)
- Supabase CLI (`npx supabase`)

## Local setup

```bash
npm install
docker compose up -d redis          # Redis for the job queue
npm run db:start                    # local Supabase: database, logins, file storage, live updates (~4 GB, once)
npm run env:local                   # writes .env.local from local Supabase (re-run any time; keeps your own keys)
npm run dev                         # web app on http://localhost:3000
npm run worker:dev                  # background worker (separate terminal)
npm run queue:ping                  # verify web → Redis → worker round-trip
```

Without an AI key, `env:local` sets `AI_PROVIDER=mock` (deterministic fake extraction) so the whole flow works
offline. Add `OPENROUTER_API_KEY` to `.env.local` (and remove `AI_PROVIDER=mock`) for real extraction, and the
`PADDLE_*` values for checkout ([docs/RUNBOOKS.md](docs/RUNBOOKS.md)). Never commit `.env.local`.

`db:start` skips Supabase's optional extras (Studio dashboard, logging, edge functions, image resizing, connection
pooler), which DocuMax doesn't use and which would add several GB. Want the Studio database browser? Run
`npx supabase start` instead.

## Scripts

| Script                         | What it does                                                 |
| ------------------------------ | ------------------------------------------------------------ |
| `npm run dev`                  | Next.js dev server (Turbopack)                               |
| `npm run worker:dev`           | BullMQ worker with watch mode                                |
| `npm run db:start` / `db:stop` | Start / stop local Supabase (only the services DocuMax uses) |
| `npm run env:local`            | Write `.env.local` from the running local Supabase           |
| `npm run check`                | Lint + typecheck + unit tests                                |
| `npm test`                     | Unit tests (Vitest)                                          |
| `npm run test:integration`     | Integration + tenancy isolation suite (local Supabase)       |
| `npm run db:reset`             | Re-apply migrations locally                                  |
| `npm run db:types`             | Regenerate DB types                                          |
| `npm run e2e`                  | Playwright end-to-end tests                                  |
| `npm run format`               | Prettier                                                     |
| `npm run build`                | Production build                                             |

## Documentation

| Doc                                                         | Contents                               |
| ----------------------------------------------------------- | -------------------------------------- |
| [PRD](docs/PRD.md)                                          | Product requirements and personas      |
| [Architecture](docs/ARCHITECTURE.md)                        | System design, pipeline, deployment    |
| [Data model](docs/DATA_MODEL.md)                            | Tables and status machines             |
| [Multi-tenancy](docs/MULTI_TENANCY.md)                      | RLS, roles, isolation tests            |
| [Document pipeline](docs/DOCUMENT_PIPELINE.md)              | OCR, AI schema, validation, review     |
| [Design system](docs/DESIGN_SYSTEM.md)                      | Tokens, type, components, page mapping |
| [Conventions](docs/CONVENTIONS.md)                          | Code structure and componentization    |
| [Testing](docs/TESTING.md)                                  | Test strategy                          |
| [Roadmap](docs/ROADMAP.md) · [Decisions](docs/DECISIONS.md) | Phases and ADRs                        |
