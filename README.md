# Bousla Center (مركز بوصلة) — Management System

Internal web app for Bousla Center (psychiatry, behavior modification, family
support, marital therapy): clients, appointments/calendar, attendance with
prepaid balances and an append-only ledger, fixed-amount specialist/center
splits, specialist statements/payouts, weekly follow-ups, assessments, and an
audit log. Arabic RTL UI for 1–2 staff users.

**Stack:** Next.js (App Router, TypeScript strict) on Cloudflare Workers (Free) via
`@opennextjs/cloudflare` · Neon Postgres + Drizzle ORM (`@neondatabase/serverless`
WebSocket `Pool`) · Managed Neon Auth (Better Auth) · Neon `assessment_files`
table (`bytea`, max 5 MB, private) for assessment reports · Tailwind CSS
(index-v3 design tokens) · Zod · React Hook Form · Vitest · Playwright.

## Local setup

Prerequisites: Node ≥ 20.19 (22 recommended, see `.nvmrc`), npm, Neon CLI (`npm i -g neon@latest`), a Neon
account. **Production has no dev/test branches attached.** Before local development
or running tests, create fresh `dev` and `test` branches from `production` —
all test, seed, perf, and migrate scripts refuse to run against `production`/`main`.

```bash
npm install
npx playwright install chromium   # once, for E2E tests

# Create fresh dev & test branches from production
neon login
neon branches create --name dev
neon branches create --name test
neon env pull --branch dev --file .env.local
neon env pull --branch test --file .env.test.local

# Append cookie secret (>= 32 chars) to .env.local and TEST_DATABASE_URL to .env.test.local
node -e "const c=require('crypto');require('fs').appendFileSync('.env.local','NEON_AUTH_COOKIE_SECRET='+c.randomBytes(32).toString('base64')+'\n')"
# In .env.test.local, set TEST_DATABASE_URL=<same value as DATABASE_URL_UNPOOLED>

# Create a staff login on dev (requires explicit --email and --name; no defaults)
npm run staff:create -- --branch dev --name "Staff" --email "staff@your-domain.example"

npm run db:migrate   # applies migrations to the dev branch (DATABASE_URL_UNPOOLED)
npm run db:seed      # demo Arabic data (idempotent; refuses production)
npm run dev          # http://localhost:3000
```

Local Cloudflare-preview (`workerd` connects directly to Neon over WebSockets using `.dev.vars`):

```bash
npm run cf:build
npx wrangler dev --port 8787
node scripts/workerd-smoke.mjs http://localhost:8787
```

> Run only one preview server at a time and kill all `wrangler`/`workerd`
> processes between rebuilds — stale previews serving an old build on :8787
> cause confusing 404/500s (learned in Stage 1).

## Commands

| Command | What |
|---|---|
| `npm run dev` | Next dev server |
| `npm run build` | Production Next build |
| `npm run start` | Start the production build |
| `npm run typecheck` / `npm run lint` | tsc / ESLint |
| `npm run test` | Vitest unit tests |
| `npm run test:db` | DB tests against the Neon `test` branch (`TEST_DATABASE_URL`) |
| `npm run test:e2e` | Playwright (builds + starts prod server on :3100 with test env) |
| `npm run test:security` | Vitest security inventory + Playwright security specs |
| `npm run db:generate` | drizzle-kit generate |
| `npm run db:migrate` | Apply migrations (dev branch by default env) |
| `npm run db:studio` | Drizzle Studio |
| `npm run db:seed` | Seed demo data (`BOUSLA_ENV_FILE=.env.test.local` targets test) |
| `npm run cf:build` | OpenNext Cloudflare build |
| `npm run cf-typegen` | Regenerate `cloudflare-env.d.ts` |
| `npm run preview` | OpenNext build + local workerd preview |
| `npm run deploy` | OpenNext build + deploy (CI normally does this) |
| `npm run secret-scan` | Scan repo/history/bundles for leaked secrets |
| `npm run staff:create` | Create Managed Neon Auth staff account (production-guarded) |
| `npm run staff:reset-password` | Reset Managed Neon Auth staff password (production-guarded) |
| `npm run perf:seed` / `perf:reset` | Seed or reset Neon `perf` branch dataset |
| `npm run perf` | Run `perf:db`, `perf:lh`, `perf:web`, and `perf:load` benchmarks |
| `npm run demo` | Local offline demo mode on `:3100` (embedded PGlite, fake JSON data, no `.env`, no Neon) |
| `npm run demo:dev` | Next dev server in local demo mode on `:3100` |
| `npm run demo:reset` | Rebuild local PGlite demo DB from `data/demo/*.json` + reconcile |
| `npm run demo:seed` | Deterministically regenerate `data/demo/*.json` & sample PDFs |
| `npm run test:demo` | Run Playwright demo QA & live-flow tests against `:3100` |
| `npm run demo:record` | Record a 1920×1080 walkthrough video + screenshots to `demo-output/` |

For demo mode details and the Arabic video script, see [docs/DEMO.md](docs/DEMO.md) and [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md). Demo code is excluded from production Cloudflare Worker builds via a build-time alias and refuses to run in Workers or with any database URL.

## Environment variables

See `.env.example` for the full list (no values). Locally they live in
`.env.local` (dev branch) and `.env.test.local` (test branch), both gitignored
and populated by `neon env pull` (plus `NEON_AUTH_COOKIE_SECRET` and
`STAFF_*` which you add yourself).

## Backups

Neon provides point-in-time restore per branch (history window depends on plan):
restore to a new branch with
`neon branches restore <new-name> "<branch>@<timestamp>"`, inspect it, then
switch traffic. For manual exports use the *direct* connection string:

```bash
neon env pull --branch production --file .env.prod.local   # review keys only; file stays local
pg_dump "$DATABASE_URL_UNPOOLED" > backup.sql               # from .env.prod.local
```

`ledger_entries` is append-only by database trigger, balances are computed
views, and every mutation writes an `audit_log` row — backups are therefore
restorable without reconciliation drift.

## Project layout

```
src/app/(app)/        authenticated app (dashboard, calendar, clients, ...)
src/app/(auth)/login  staff login
src/app/api/auth      Managed Neon Auth proxy handler
src/app/api/files     private assessment file upload/serve
src/components/ui     shadcn-style primitives (themed per docs/index-v3)
src/components/domain feature components (shell, forms, calendar, timeline…)
src/db/schema         Drizzle schema (core, appointments, billing, assessments)
src/db/migrations     drizzle-kit migrations (+ custom SQL: guards/functions/views)
src/db/queries        server-side read queries
src/lib               money, dates (Africa/Cairo), whatsapp, csv, auth, env…
src/server/actions    server actions (requireStaff + Zod + audit)
tests/unit|db|security  Vitest suites      e2e/  Playwright (stageNN + security/)
docs/                 PRD, PLAN, STAGE_LOG, SECURITY, ASSUMPTIONS, BLOCKERS
```

Deployment is documented step-by-step for the owner in [DEPLOY.md](DEPLOY.md).
Design source of truth: `docs/index-v3/`. Business rules: `docs/PRD.md` §4.
