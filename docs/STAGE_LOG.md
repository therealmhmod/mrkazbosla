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
