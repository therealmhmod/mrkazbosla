# AGENTS.md: Bousla Center Management System

Instructions for AI coding agents (OpenCode, Google Antigravity). Read this file first in every session. Then read `docs/PRD.md` and `docs/PLAN.md`.

## Project
Internal web app for Bousla Center (psychiatry, behavior modification, family support, marital therapy). Manages clients, appointments, attendance, prepaid balances, payments, fixed-amount specialist/center splits, specialist statements, and weekly follow-ups. UI is Arabic RTL. 1-2 staff users, no roles.

## Stack
Next.js (App Router) + TypeScript strict, Tailwind CSS, shadcn/ui, **Cloudflare Workers** (Free plan) via `@opennextjs/cloudflare`, **Neon** Postgres, **Drizzle ORM** (`drizzle-orm/neon-serverless` + `@neondatabase/serverless` WebSocket `Pool`), **Managed Neon Auth** (`@neon/auth`, public sign-up disabled), **Neon Postgres `assessment_files`** (`bytea`, max 5 MB, private) for uploaded assessment reports, Zod, React Hook Form, React Flow + `@dagrejs/dagre` (lazy-loaded on timeline Mind Map), date-fns + date-fns-tz, Vitest, Playwright, `@axe-core/playwright`, **npm**.

Do not swap any of these (for example Supabase, Prisma, NextAuth, Vercel, vinext) without asking.

## UI Reference
The approved UI lives in `docs/index-v3/`. **Before building any screen, open the matching file(s) there and match layout, components, spacing, colors, and Arabic copy.** `docs/index-v3` is the only source of truth for the UI. If a needed screen is missing there, ask, or follow the tokens and patterns of the existing screens. Do not redesign.

## Working Rules
1. Work on **one phase / one task at a time** as given in the prompt. Do not build ahead.
2. Before coding, state a short plan (3-6 bullets). After coding, run typecheck, lint, and tests and report results.
3. Ask when requirements are ambiguous. Do not invent business rules. Money rules in `PRD.md` section 4 are authoritative.
4. Keep diffs small and focused. Do not rewrite unrelated files.
5. Do not add dependencies without saying why. Watch Worker bundle size.
6. Never commit secrets. `.env.example` must list every variable without values.
7. Git: work on a feature branch, small commits with clear messages (`feat:`, `fix:`, `chore:`), open a PR to `main`. Never force-push `main`.

## Language and UI
- Code, comments, commit messages, identifiers: **English**.
- All user-facing text: **Arabic**, centralized in `src/lib/i18n/ar.ts`.
- `<html lang="ar" dir="rtl">`.
- Tailwind **logical properties only** (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`). No `ml-*`, `mr-*`, `left-*`, `right-*`, `text-left`, `text-right` unless intentionally physical.
- Directional icons (arrows, chevrons) flip in RTL.
- Numbers in Western digits (0-9). Phone numbers and amounts rendered with `dir="ltr"` inside RTL text.
- Currency EGP, shown like `220 ج.م`.
- **RTL & Forms Conventions:**
  - Never overlay addons (`"أيام"`, `"ج.م"`, icons, shortcut badges, eye toggles) onto inputs with `position: absolute`. Always use `InputGroup` (`src/components/ui/input.tsx`), where `startAddon`, `<input className="min-w-0 flex-1">`, and `endAddon` are flex siblings.
  - Use `Input` / `InputGroup` with `dir="ltr"` for numbers, money, phones, emails, and dates — they automatically align to RTL inline-start (`text-end` on a `dir="ltr"` element = physical right). Normalize pasted Arabic-Indic digits with `normalizeDigits()` (`src/lib/digits.ts`).
  - Physical Tailwind classes (`ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*`, `text-left`, `text-right`, `rounded-l-*`, `rounded-r-*`, `border-l-*`, `border-r-*`, `space-x-*`) are blocked by `npm run lint:rtl` (run automatically by `npm run lint`); intentional exceptions require an inline `// rtl-allow-physical` comment.

## Cloudflare Workers Rules
- No filesystem at runtime, no long-lived connections, no module-level singletons that capture `env`.
- Get bindings and secrets with `getCloudflareContext()`. Create the **DB client and Better Auth instance per request** (`getDb()`, `getAuth()` helpers).
- Database in the Worker connects directly to Neon over WebSockets (`@neondatabase/serverless` `Pool` + `drizzle-orm/neon-serverless`, 1 connection per request closed via `waitUntil`/`finally`) using the `DATABASE_URL` secret. No Hyperdrive binding is used.
- Middleware: edge-compatible only. Use it for a cheap session-cookie presence check and redirect. Do **not** use Node-runtime middleware/proxy. Real session validation happens in the `(app)` layout, server actions, and route handlers via `requireStaff()`.
- Pin the Next.js version to what `@opennextjs/cloudflare` supports. Check its docs before upgrading Next.js.
- Config files: `wrangler.jsonc`, `open-next.config.ts`. Keep `nodejs_compat`. Regenerate binding types with `npm run cf-typegen` after changing bindings.
- Uploads and assessment files go to **Neon Postgres** (`assessment_files` table, `bytea`, max 5 MB, magic-byte validated). Never public. Serve only via an authenticated route handler (`/api/files/[...key]`). No R2 bucket is used.
- Secrets: Cloudflare Dashboard → Variables and Secrets (type: Secret). Never in `wrangler.jsonc`.
- **Neon branches & production guard:** Production runs with only the default `production` branch (no `dev`/`test`/`perf` branches attached). All test, seed, perf, and migrate scripts refuse to run against `production`/`main` (`ALLOW_PRODUCTION_MIGRATE=1` only unlocks migrations, never seeds or tests). Before future local development, create fresh branches first: `neon branches create --name dev` and `neon branches create --name test`.
- **Local Demo Mode (`DEMO_MODE=1`):** Runs locally on `:3100` (`.next-demo/`) against embedded PGlite (`data/demo/.runtime/`, loaded from `data/demo/*.json`). Demo mode is OFF unless `DEMO_MODE=1` is explicitly set, refuses to start in Cloudflare Workers / `APP_ENV=production` / any external `DATABASE_URL` or `NEON_AUTH_BASE_URL`, and **must never be bundled into the Cloudflare Worker** (`next.config.ts` aliases `@/demo/runtime-bridge` to `src/lib/demo-noop-bridge.ts` whenever `DEMO_MODE !== "1"`, verified by `tests/unit/worker-bundle-demo-exclusion.test.ts`). See `docs/DEMO.md`.

## Authentication and Authorization
- Better Auth, email + password, **public signup disabled**. Staff accounts are created by `scripts/create-staff.ts`. Verify the signup endpoint is rejected.
- Every server action, route handler, and protected page calls `requireStaff()` first. No exceptions. The browser never talks to the database.
- Do not enable Neon Data API or Neon Auth.
- Cookies: secure, httpOnly, sameSite lax. Set `trustedOrigins` and `baseURL` from env.

## Money Rules (never break)
- DB type `numeric(12,2)`. In TS use a decimal helper or integer piasters in `lib/money.ts`. **Never use floating point for money.**
- Specialist share is a **fixed EGP amount** per (specialist, service), not a percentage. Center share = final price - specialist share.
- Discount is a fixed amount; the center absorbs it unless the PRD says otherwise.
- Marking attendance is **one atomic PL/pgSQL function**: update appointment, insert session with **snapshot** of price/discount/shares, insert ledger charge, upsert weekly follow-up. UI code must not reimplement this.
- `ledger_entries` is **append-only** (DB trigger blocks UPDATE/DELETE). Corrections are reversal entries.
- Client balance is **computed** from the ledger (view), never an editable column.
- Advance payment is money, not a session bundle. No-show and cancelled sessions charge nothing.
- Past sessions never change when prices or shares change (snapshots).

## Database Rules
- Schema in `src/db/schema/*.ts` (Drizzle). Generate migrations with drizzle-kit. Functions, views, and triggers go in **custom SQL migrations** (`drizzle-kit generate --custom`). Never edit an applied migration; add a new one.
- Apply migrations to the target database **before** deploying code that needs them. Keep each change backward compatible for one deploy.
- Soft delete with `archived_at` for clients, specialists, services. Never hard delete financial rows.
- `timestamptz`, store UTC, display `Africa/Cairo`.
- Indexes: client name/phone search, appointments (specialist_id, starts_at), ledger (client_id), followups (week_start).
- Every mutation writes an `audit_log` row via a shared helper.
- Use transactions (`db.transaction`) for multi-step writes that are not already inside a SQL function.

## Code Conventions
- TypeScript strict, no `any`. Parse unknown input with Zod at every boundary.
- Server actions return `{ ok: true, data } | { ok: false, error }`.
- Server Components by default. Client Components only for interactivity.
- `components/ui` (shadcn primitives), `components/domain` (features). Files under ~250 lines.
- Names: files `kebab-case`, components `PascalCase`, DB `snake_case`.
- Every screen handles loading, empty, and error states.
- Accessibility: labels, focus states, keyboard-navigable dialogs.

## Loading and Feedback Conventions
- **Shared primitives (never duplicate ad-hoc spinners):**
  - `Button` (`src/components/ui/button.tsx`): pass `loading={isPending}` and `loadingText={ar.loading.saving}` on every mutation button; keeps size stable, sets `disabled` + `aria-busy="true"`, and provides instant pressed feedback.
  - `Skeleton` / `PageLoadingShell` (`src/components/ui/skeleton.tsx`): static layout-matched shapes for every route's `loading.tsx` (zero user data, zero extra Worker CPU).
  - `NavigationProgress` + `dispatchNavStart()` (`src/components/domain/navigation-progress.tsx`): slim RTL top progress bar; auto-triggers on internal `<a>` clicks, call `dispatchNavStart()` before programmatic `router.push()`.
  - `NavLinkIndicator` (`src/components/domain/nav-link-indicator.tsx`): uses Next.js `useLinkStatus()` inside `<Link>` for instant nav/tab pending indicators.
  - `runWithTimeout` / `fetchWithTimeout` (`src/lib/action-timeout.ts`): wrap client server-action and fetch calls so no UI ever hangs indefinitely (18 s default, Arabic timeout/network error).
  - `SlowWaitNotice` (`src/components/domain/slow-wait-notice.tsx`): shows Neon cold-start notice on slow first load and calm Arabic wait message at 5 s.
  - `showToast` (`src/components/domain/toast-provider.tsx`) & `OfflineBanner` (`src/components/domain/offline-banner.tsx`).
  - `useDelayedPending` (`src/lib/use-delayed-pending.ts`): 150 ms delay / 400 ms min-visible anti-flicker hook.
- **Double-submit prevention:** Money mutations (`markAttended`, `recordPayment`, `recordPayout`) use a `submittingRef` guard in addition to `disabled={isPending}`.
- **Reduced motion:** All animations (`.bousla-skeleton`, `.bousla-spin`, `.bousla-progress-bar`) stop cleanly under `prefers-reduced-motion: reduce`.
- **Testing slow states locally:** Set `SLOW_MODE_MS=600` in dev or local demo mode (`src/lib/slow-mode.ts`). Production (`APP_ENV=production`, Cloudflare Workers, or non-demo `NODE_ENV=production`) unconditionally ignores `SLOW_MODE_MS` (verified by `tests/unit/slow-mode.test.ts`).

## Archive and Delete Conventions
- **Three-level lifecycle:** `active` → `archived` (`archived_at`) → `trash` (`deleted_at`) → `purged` (hard-delete only when zero history) or `anonymized` (clients with history: all PII, files, notes, and audit summaries wiped while sessions, payments, and `ledger_entries` remain intact).
- **Financial immutability:** Payments, specialist payouts, sessions, and `ledger_entries` are NEVER hard-deleted. Use `void_payment` (appends a `reversal` ledger entry) and `void_payout` (sets `voided_at`/`void_reason`).
- **Atomic SQL functions:** All multi-table lifecycle operations live in migration `0013_lifecycle_functions.sql` (`archive_*`, `trash_*`, `restore_*`, `purge_or_anonymize_client`, `purge_specialist`, `purge_service`, `void_payment`, `void_payout`, `delete_appointment`) and are invoked via `src/server/actions/lifecycle.ts` (`withStaffAction` + `writeAudit`).
- **Active-by-default queries:** All list, picker, search, dashboard, and follow-up queries default to `view = "active"` (`archived_at IS NULL AND deleted_at IS NULL AND anonymized_at IS NULL`). Historical reports and statements still resolve archived/trashed/anonymized names so money reconciles.
- **UI primitives:** Use `LifecycleTabs`, `LifecycleRowActions`, `LifecycleActionDialog`, and `VoidPaymentButton`/`VoidPayoutButton` (`src/components/domain/`). Every archive/trash action shows a `"تراجع"` undo toast; every permanent delete/anonymize requires typed confirmation (`"حذف نهائي"` or entity name).

## Security and Privacy
- Sensitive mental-health data. Authenticated access only. No public R2 bucket, no public URLs for files.
- Never log client names, phones, notes, or tokens.
- Validate upload type and size server-side.
- Never expose DB credentials or secrets to the client bundle. Only `NEXT_PUBLIC_*` vars reach the browser, and none may hold secrets.

## Testing
- Vitest unit tests for money helpers and pure logic.
- DB tests against a **Neon test branch** (`TEST_DATABASE_URL`) for SQL functions: normal charge, discount, two specialists with different shares, deposit then multiple sessions, restricted deposit, insufficient balance (debt), undo attendance, price change not affecting past sessions, append-only ledger.
- Playwright E2E for: login -> create client -> deposit -> book -> attend -> follow-up appears -> specialist statement.
- A task is not done until typecheck, lint, and relevant tests pass.

## Commands
```
npm run dev                  # next dev
npm run build                # next build
npm run typecheck            # tsc --noEmit
npm run lint                 # eslint .
npm run test                 # vitest unit tests
npm run test:db              # vitest DB tests on Neon `test` branch
npm run test:e2e             # playwright against production build
npm run test:security        # vitest security inventory + playwright security specs
npm run secret-scan          # scan repo, git history, and built bundles
npm run db:generate          # drizzle-kit generate
npm run db:migrate           # apply migrations (refuses production without override)
npm run db:studio            # drizzle-kit studio
npm run db:seed              # idempotent Arabic demo seed
npm run cf-typegen           # wrangler types
npm run cf:build             # opennextjs-cloudflare build
npm run preview              # opennextjs-cloudflare build && preview
npm run deploy               # opennextjs-cloudflare build && deploy
npm run staff:create         # create Managed Neon Auth staff account (production-guarded)
npm run staff:reset-password # reset Managed Neon Auth staff password (production-guarded)
```

## Definition of Done
Feature works in Arabic RTL and matches `docs/index-v3`, authorization verified, money logic tested, migrations applied, no type or lint errors, deploy healthy, short summary of what changed and what is left open.

## When Unsure
Stop and ask. Prefer a clarifying question over a guess, especially on money, auth, and data deletion.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
