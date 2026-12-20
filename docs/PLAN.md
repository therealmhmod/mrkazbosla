# PLAN: Bousla Center Management System

Companion to `PRD.md`. Follow phases in order. Each phase ends with a working, testable, **deployed** slice.

UI reference: `docs/index-v3/` contains the approved UI screens. Implement screens to match it (see `AGENTS.md`).

## Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript strict | Server Components + Server Actions |
| Adapter / runtime | `@opennextjs/cloudflare` on **Cloudflare Workers** | Real Next.js build. `nodejs_compat` flag. See Decision D1 |
| UI | Tailwind CSS + shadcn/ui | RTL via logical properties (`ms-`, `me-`, `ps-`, `pe-`) |
| Font | IBM Plex Sans Arabic or Cairo | via `next/font` |
| Database | **Neon** Postgres | Branches for preview/test |
| DB access | **Drizzle ORM** | schema in TS, migrations via drizzle-kit (+ custom SQL migrations) |
| DB connection | **Cloudflare Hyperdrive** binding + `postgres` (postgres.js) driver | Supports real transactions. Fallback: `@neondatabase/serverless`. See D2 |
| Auth | **Better Auth** (self-hosted library) | Drizzle adapter, email + password, public signup disabled |
| Files | **Cloudflare R2** (private bucket, Worker binding) | Assessment reports; served only through authenticated route |
| Validation | Zod | shared by forms and server actions |
| Forms | React Hook Form | |
| Tables | TanStack Table | |
| Calendar | FullCalendar (RTL, Arabic) or custom week grid | decide in Phase 2 |
| Mind map | React Flow (`@xyflow/react`) | custom nodes, RTL aware |
| Dates | date-fns + date-fns-tz (Africa/Cairo) | |
| Tests | Vitest (unit + DB tests against a Neon test branch), Playwright (E2E) | |
| Source control | GitHub | `main` protected, feature branches + PRs |
| CI | GitHub Actions: typecheck, lint, unit tests, (optional) DB migration job | |
| CD | Cloudflare Workers Builds (Git integration) deploys on push to `main` | preview builds for PR branches |

## Decisions

**D1: OpenNext vs vinext.** Cloudflare now recommends *vinext* (Next.js API reimplemented on Vite, currently beta) for new projects, while OpenNext (adapter over the real `next build`) remains supported. We choose **OpenNext** because this app handles money and sensitive health data and should run on the real Next.js compiler. Revisit after v1 ships. Switching later is possible (`vinext check` shows compatibility). Do not switch during the build.

**D2: Hyperdrive + postgres.js for the app, direct URL for tooling.**
- Worker runtime: `env.HYPERDRIVE.connectionString` -> `postgres()` -> `drizzle()`. Create the client **per request**, never as a module-level global.
- Local dev, drizzle-kit and tests: plain `DATABASE_URL` (Neon direct connection string).
- Reason: interactive transactions work, Better Auth's Drizzle adapter works without HTTP-driver limits.
- If Hyperdrive causes trouble, fall back to `@neondatabase/serverless` over WebSockets (`Pool`), not HTTP (HTTP driver has no interactive transactions).

**D3: Authorization in the app layer (no Supabase-style RLS).** The browser never talks to the database. Every server action, route handler, and protected page calls `requireStaff()` (validates Better Auth session). Neon Data API and Neon Auth are NOT enabled. Optional defense in depth: use a dedicated Postgres role for the app.

**D4: Atomic money operations are PL/pgSQL functions** (single call = single transaction) in custom SQL migrations, called from Drizzle via `sql`. Works on every driver and cannot be bypassed by UI code.

## Architecture Principles
1. Money logic lives in SQL functions (and `lib/money.ts` for formatting/parsing), never in UI components.
2. Ledger is append-only (DB trigger blocks UPDATE/DELETE). Balance is computed from a view.
3. Attendance is one atomic function: update appointment -> insert session snapshot -> insert ledger charge -> upsert follow-up.
4. Snapshots on session rows protect history from price changes.
5. Soft delete via `archived_at`. No hard delete of financial rows.
6. All timestamps `timestamptz`, displayed in Africa/Cairo.
7. Every mutation writes to `audit_log`.
8. Per-request DB client and per-request Better Auth instance (Workers have no safe module-level state tied to env).

## Cloudflare Workers Constraints (agents must respect)
- No filesystem at runtime. No long-lived connections. No module-level DB or auth singletons that capture `env`.
- Access bindings via `getCloudflareContext()` (OpenNext). Secrets via `wrangler secret put` / dashboard, never in the repo.
- Next.js middleware runs on the edge-compatible runtime only. Do **not** rely on Node-runtime middleware/proxy. In middleware do a cheap cookie-presence check only (Better Auth `getSessionCookie`); do the **real** session validation in the (app) layout, server actions, and route handlers.
- Pin a Next.js version supported by the installed `@opennextjs/cloudflare` (check its docs before upgrading).
- Worker bundle size limit applies (Workers Free is small; this app will likely need the **Workers Paid** plan). Check bundle size after each phase (`wrangler deploy --dry-run` output).
- Set `compatibility_date` to the date of project creation and keep `nodejs_compat`.
- Use R2 for uploads. Images: use Cloudflare Images binding only if needed, otherwise `unoptimized` images.

## Environments
| Env | App | DB |
|---|---|---|
| local | `next dev` | Neon branch `dev` via `DATABASE_URL` |
| preview | Workers Builds preview per branch | Neon branch per PR or shared `preview` |
| production | Worker on custom domain | Neon `main` branch via Hyperdrive |

Env vars / bindings: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `DATABASE_URL` (local/tooling only), binding `HYPERDRIVE`, R2 binding `FILES`.

## Folder Structure
```
docs/            PRD.md, PLAN.md, index-v3/ (UI reference)
src/
  app/
    (auth)/login
    api/auth/[...all]/route.ts       Better Auth handler
    api/files/[key]/route.ts         authenticated R2 file streaming
    (app)/dashboard, clients/[id]/..., calendar, followups, specialists/[id]/statement, services, finance, settings
  components/ (ui/, domain/)
  db/
    schema/ (auth.ts, core.ts, billing.ts ...)
    index.ts       getDb() per request
    migrations/    drizzle-kit output + custom SQL (functions, views, triggers)
  lib/
    auth.ts        getAuth() per request
    auth-client.ts
    require-staff.ts
    money.ts
    dates.ts
    i18n/ar.ts
    validators/
  server/actions/
scripts/ (create-staff.ts, seed.ts)
wrangler.jsonc
open-next.config.ts
drizzle.config.ts
```

## Phases

### Phase 0: Foundations and deploy pipeline (1 day)
- Git repo on GitHub, branch protection, CI workflow (typecheck, lint, test).
- Next.js + TS strict + Tailwind + shadcn/ui, RTL setup, Arabic font, `ar.ts` strings.
- OpenNext for Cloudflare: `open-next.config.ts`, `wrangler.jsonc` (assets binding, `nodejs_compat`, observability), scripts `preview`, `deploy`, `cf-typegen`.
- Neon project + `dev` branch. Drizzle config. Hyperdrive config for production. `getDb()` helper.
- Better Auth with Drizzle adapter, auth tables migrated, `/api/auth/[...all]`, login page, signup disabled, `scripts/create-staff.ts`, `requireStaff()`, cookie-check middleware.
- App shell matching `docs/index-v3`.
- First deploy to Workers via Workers Builds from GitHub. Verify login works in production.
- Done when: production URL shows login, a staff user can sign in, anonymous users cannot reach (app) routes, CI is green.

### Phase 1: Core Data (1-2 days)
- Drizzle schema + migrations: `clients`, `client_relations`, `specialists`, `services`, `specialist_services`, `specialist_hours`, `audit_log`, `settings`.
- CRUD UIs: Specialists, Services (share matrix), Clients (list, search, create, edit, archive). Match `docs/index-v3`.
- Seed script with Arabic sample data.
- Done when: can create everything and see derived center share. Deployed.

### Phase 2: Appointments and Calendar (2-3 days)
- `appointments` with overlap protection (exclusion constraint or checked in server code inside a transaction).
- Calendar day/week, create/edit/cancel/reschedule, weekly recurrence, conflict warnings, working hours.
- Done when: booking, moving, cancelling work without conflicts.

### Phase 3: Attendance, Ledger, Payments (3-4 days) - critical
- `sessions`, `payments`, `ledger_entries` (append-only trigger), view `client_balances`.
- Custom SQL migrations: `mark_attended`, `mark_no_show`, `cancel_appointment`, `undo_attendance`.
- UI: attendance dialog, payments tab and ledger, add payment, balance card.
- DB-level tests (Vitest against a Neon test branch) for every money scenario in PRD section 4.
- Done when: balances always equal ledger sums and all scenarios pass.

### Phase 4: Follow-ups (1-2 days)
- `followups`, weekly page, statuses, notes, `tel:` and `wa.me` links, template in settings, counters and filters.

### Phase 5: Client Profile, Timeline, Assessments (2-3 days)
- Profile tabs. SQL view `client_timeline_events`. React Flow mind map + list view.
- Assessments with R2 uploads. Files are served only by `/api/files/[key]` after `requireStaff()`. Validate type and size on upload.

### Phase 6: Specialist Statements and Finance (2 days)
- `specialist_payouts`, statement page (range, payouts, remaining), print stylesheet, CSV export.
- Finance: daily cash, revenue reports, debts, remaining deposits. Reconciliation tests.

### Phase 7: Dashboard, Polish, Hardening (1-2 days)
- Dashboard, audit log page, empty/loading/error states, Playwright E2E.
- Security review (auth on every action, no public R2, no PII in logs, secrets only in Cloudflare), backups (Neon PITR / branch snapshots), custom domain, README.

Total: roughly 2-3 weeks of focused AI-assisted work.

## Definition of Done (each phase)
- Migrations generated, applied to dev, and applied to production before the code that needs them deploys.
- Authorization verified: unauthenticated calls to every action/route fail.
- Arabic RTL checked against `docs/index-v3`.
- Money-related code covered by tests.
- Typecheck, lint, tests pass in CI. Production deploy healthy. Bundle size noted.

## Risks
| Risk | Mitigation |
|---|---|
| Money bugs | Ledger + snapshots + SQL functions + tests |
| Workers bundle size / compatibility | Check size each phase, avoid heavy server deps, keep client libs client-side |
| Better Auth or Drizzle quirks on Workers | Per-request instances, follow adapter docs, early deploy in Phase 0 |
| Migration/deploy ordering | Apply migrations first, keep changes backward compatible for one deploy |
| RTL glitches | Logical properties only, compare to `docs/index-v3` |
| Sensitive data leak | Auth everywhere, private R2, minimal logging |
| Scope creep | Park in "Later" |

## Later (not in v1)
Center expenses, online booking, automatic WhatsApp API, SMS reminders, roles and permissions, multi-branch, client portal, import from Excel.
