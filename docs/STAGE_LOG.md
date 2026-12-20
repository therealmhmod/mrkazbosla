# Stage log

Gate per stage: typecheck + lint clean, unit/DB tests, Playwright (production build),
security suite, `next build`, and (Stages 0/4/8/11) OpenNext build + workerd smoke.
Local commits only (`stage N: ...`), never pushed.

## Stage 0 — Foundation and compatibility proof · 2026-12-20
Built:
- Neon branches `dev` + `test` created (children of production; long-lived, no TTL).
  Local dev env = `dev` branch (`.env.local`); tests = `test` branch (`.env.test.local`,
  `TEST_DATABASE_URL`). Production branch untouched by migrations/tests.
  Test/dev staff users created on those branches only; sign-up verified disabled
  (`400 EMAIL_PASSWORD_SIGN_UP_DISABLED`) on production/dev/test.
- RTL app shell per `docs/index-v3` (right sidebar, topbar search + جديد menu,
  user menu/logout, mobile bottom nav), gold/amber tokens, IBM Plex Sans Arabic
  via `next/font`, shadcn-style `components/ui` primitives, Arabic strings in
  `src/lib/i18n/ar.ts`.
- OpenNext + `wrangler.jsonc` (assets, `nodejs_compat`, observability,
  compatibility_date 2026-12-20, placeholder HYPERDRIVE + R2 FILES) ;
  `initOpenNextCloudflareForDev` for local bindings; `cf-typegen` types generated.
- DB layer: `getDb()` per request, `postgres.js` + Drizzle; Hyperdrive string in
  Worker, `DATABASE_URL` otherwise (placeholder local Hyperdrive ignored).
- Auth: Managed Neon Auth — per-request server instance, `/api/auth/[...path]`
  handler, client, Arabic `/login`, legacy `/auth/sign-in` redirect,
  `requireStaff()` in `src/lib/require-staff.ts`, edge cookie-presence
  `middleware.ts` (real validation in (app) layout/actions/routes).
- Custom `not-found` (root + lighter (app) variant), `error`, `(app)/error`,
  `global-error` — Arabic, digest reference id, no stack/SQL shown.
- Security headers in `next.config.ts` (CSP frame-ancestors 'none', nosniff,
  X-Frame-Options DENY, Referrer/Permissions/HSTS, no X-Powered-By,
  Cache-Control private no-store on app routes).
- Removed earlier setup-proof code (public status page, realtime setup-checks
  dashboard, `pg` driver) — Realtime decision deferred to Stage 7 (see ASSUMPTIONS).
- Scripts: dev/build/start/typecheck/lint/test/test:db/test:e2e/test:security/
  db:generate/db:migrate/db:studio/cf-typegen/preview/cf:build.

Tests:
- typecheck PASS, lint PASS (0 errors/warnings).
- Unit (Vitest): 14 passed (money, Cairo dates).
- DB (Vitest, Neon `test` branch): 1 passed (connection; no migrations yet).
- Security (Vitest inventory + Playwright): 4 + 4 passed — route inventory,
  sign-up rejected, `x-middleware-subrequest` forgery still denied (CVE-2025-29927;
  Next.js 16.5.3 installed), headers, custom 404 signed-out.
- Playwright (production build vs test branch): 9/9 passed incl. login success/
  failure, protected redirect, logout, no horizontal overflow at 1280px/390px.
  Screenshot: `e2e/screenshots/stage00-clients-390.png` (gitignored).
- `npm run build` PASS. `opennextjs-cloudflare build` PASS.
- **Workerd smoke PASS** (`scripts/workerd-smoke.mjs`): login page 200, real
  staff sign-in succeeds in workerd, protected `/clients` renders with session
  validation, sign-up rejected. Managed Neon Auth therefore works on Workers
  through OpenNext — no self-hosted fallback needed.
- Bundle size: `.open-next` total 21.73 MB uncompressed (server-functions
  19.91 MB, assets 1.17 MB) before any domain code; watch per stage.

Bugs found & fixed:
- Playwright label strict-mode violations (show-password button) → `#email`/`#password` locators.
- DB global-setup failed with zero migrations (no journal) → skip migrate until Stage 1.
- Duplicate `القائمة الرئيسية` aria-labels (sidebar + mobile nav) → distinct mobile label (a11y fix).
- Stale `.next/types` after deleting routes → cleared build cache (not a code issue).

Open items: DB query through Hyperdrive in workerd gets exercised in Stage 1 (no DB
queries exist yet); middleware.ts deprecation warning from Next 16 (kept deliberately —
`proxy.ts` would be Node-runtime, incompatible with Workers; see ASSUMPTIONS).
Windows OpenNext warning: build works, WSL recommended by upstream only.

## Stage 1 — Core data · 2026-12-20
Built:
- Drizzle schema + migrations `0000` (clients, client_relations, specialists,
  services, specialist_services with fixed-amount share, specialist_hours,
  client_specialist_links, audit_log, settings) and custom `0001_search_indexes`
  (pg_trgm GIN indexes on client name/phone). Applied to `dev` only (guard in
  `scripts/db-migrate.ts` refuses production). Seed (`scripts/seed.ts`, idempotent)
  run on dev: 5 specialists, 8 services (incl. IQ assessment), share matrix,
  15 clients incl. children with guardians, links, relations, settings defaults.
- Helpers: `withStaffAction` (requireStaff + Zod → `{ok,data}|{ok:false,error,
  fieldErrors}`), `writeAudit`, Zod validators with Arabic messages
  (Egyptian phone `01[0125]…`, child guardian requirement, fixed-amount money).
- Server actions: services CRUD + activate/archive; specialists CRUD + archive,
  matrix save (transactional upsert/delete, share ≤ price validated), hours save
  (transactional replace); clients create/update (relations replaced in tx) + archive.
- Screens per index-v3: Services (list, create/edit dialog, active toggle, archive
  confirm), Specialists (list, create dialog, profile tabs: info form, services/
  prices matrix with derived center share, weekly hours Sat-first), Clients
  (search + status/specialist filters, pagination, create/edit form with guardian
  section auto-derived from DOB, fixed-EGP discount, related-client chips, archive).
  Settings remains the Stage-0 stub (full settings in Stage 4).
- Workerd local preview now uses gitignored `wrangler.local.jsonc` (generated by
  `scripts/make-local-wrangler.mjs`) so miniflare Hyperdrive proxies the dev DB —
  workerd itself cannot open raw TCP to Neon (placeholder string is ignored in code).

Tests:
- typecheck PASS, lint PASS.
- Unit: 24 passed (money incl. center-share derivation, Cairo dates, validators,
  action guard rejects unauthenticated + Arabic field errors).
- DB (test branch, migrations applied by global setup): 5 passed — client
  create/search by name+phone, archive keeps row, fixed share + derived center
  share, hours unique-per-day rejection, audit row written (no PII in summary).
- Playwright (production build, test branch): 14/14 passed incl. Stage 0 regression
  and Stage 1 journeys — service create/edit-price/archive, specialist create +
  matrix share save + hours save, client child validation → guardian → search →
  edit → archive → edit URL shows custom 404. Screenshots in `e2e/screenshots/`.
- Security: `tests/security` inventory PASS; `e2e/security` 6/6 (Stage 0 + Stage 1:
  signed-out core pages redirect, malformed specialist id = custom 404).
- `npm run build` PASS; `opennextjs-cloudflare build` PASS.
- **Workerd smoke PASS** with real DB queries: login, protected `/clients` renders
  seeded rows from the dev branch through local Hyperdrive, sign-up rejected.
  (Earlier 500s were caused by multiple zombie preview processes serving a stale
  build on :8787 while a rebuild was in flight — diagnosed via a temporary
  diagnostic route, since removed; all preview processes now killed between runs.)
- Bundle: `.open-next/server-functions` 20.98 MB uncompressed (Stage 0: 19.91 MB).

Bugs found & fixed:
- Duplicate `dateOfBirth` key in client-form defaults (TS1117) → restructured defaults.
- ESLint linted `.open-next` build output → added gitignored dirs to ignores.
- React Hook Form `watch()` triggered react-compiler warnings → switched to `useWatch`.
- `server-only` and `next/headers` break under Vitest → test aliases/stubs; auth import
  made lazy in `server-action.ts` so the guard is unit-testable.
- `(app)/loading.tsx` streaming made entity `notFound()` return HTTP 200 → removed the
  segment loading boundary (entity pages await data in-page; real HTTP 404 verified).
- 390px horizontal overflow: table scrollable overflow propagated to `html.scrollWidth`
  (Chrome RTL) → `overflow-x: clip` on html/body, `min-w-0` on main/topbar search,
  secondary client columns hidden on small screens, and the overflow test now measures
  true page-level overflow (elements outside scroll containers).

Open items: clients list balance/last-visit columns are placeholders until Stage 3
(ledger) / Stage 2 (appointments); discount UI is a fixed EGP amount per PRD §4
(index-v3 prototype showed % — PRD wins, noted in ASSUMPTIONS).
