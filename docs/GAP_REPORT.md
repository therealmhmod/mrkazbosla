# Gap Report — Bousla Center (Round 2 Stage R1 Audit)

Date: 2026-12-22
Branch: `build/bousla-v1` (verified against Neon `dev` and `test` branches; `perf` branch created as child of `dev`).

## 1. Baseline Verification Summary

| Check | Result | Details |
|---|---|---|
| `npm run typecheck` | PASS | 0 errors |
| `npm run lint` | PASS | 0 errors, 0 warnings |
| `npm run test` (Vitest unit) | PASS | 48/48 passed |
| `npm run test:db` (Vitest DB on `test`) | PASS | 24/24 passed (after raising `db` project `testTimeout` from 5s to 30s; 1 test timed out at 5015ms on remote Neon RTT) |
| `vitest --project security` | PASS | 6/6 passed |
| `npm run test:e2e` (Playwright prod build) | PASS | 45/45 existing specs passed (after fixing `stage00-foundation.spec.ts` logout test which revoked the shared `AUTH_FILE` session under Stage 11's 60s `sessionDataTtl`) |
| `e2e/stage-r1-audit.spec.ts` (axe + console/page errors) | PASS (after R1 a11y fix) | 0 console errors, 0 page errors across 18 routes; fixed 2 critical `aria-allowed-attr` (`aria-pressed` on `<Link>`) on `/clients` and `/calendar`; 1 moderate `heading-order` on `/specialists/[id]?tab=statement` queued for R3 |
| `npm run secret-scan` | PASS | 23 local secret values checked across 218 tracked files, git history, and client bundles; 0 findings |
| `npm run build` | PASS | Next.js 16.5.3 (Turbopack) |
| `npm run cf:build` + `wrangler deploy --dry-run` | PASS | Worker bundle: **7822.84 KiB uncompressed / 1640.59 KiB (~1.60 MiB) gzipped** |
| Local `workerd` smoke (`127.0.0.1:8787`) | PASS | 4/4 checks (login page 200, real login, protected `/clients`, sign-up 400 rejected) |
| TODO / FIXME / `.skip` / `.only` scan | CLEAN | 0 occurrences in `src/`, `tests/`, `e2e/` |

## 2. Feature Audit Against PRD §5.1 – §5.10 & Build Plan

| PRD Section | Feature | Status | Evidence & Findings |
|---|---|---|---|
| §5.1 | Client Management (CRUD, child/guardian, related clients, fixed discount, search/filters, archive, profile tabs) | **Done** | Verified by `stage01-core.spec.ts`, `tests/db/core.test.ts`. Note: client search currently uses `ilike` without Arabic normalization (`أإآ→ا`, `ى→ي`, `ة→ه`, tashkeel) — will be added in R7. |
| §5.2 | Client Journey / Timeline (المسار) | **Broken / Partial** | **Critical bugs:** (1) `TimelineToolbar` submits checkbox `name="types"` producing `string[]` in Next.js `searchParams`, crashing `(sp.types ?? "").split(",")` with a 500 error; (2) Date range filtering is done in JS after fetching all rows, lacks `from > to` validation, clear button, presets, and Cairo day-boundary SQL queries; (3) Visual layout in React Flow is disorganized with manual overlapping coordinates and lacks swimlanes, clustering, and details panel. Fixed in R2 (date-range/filter contract) and R4 (full redesign). |
| §5.3 | Specialists & Services (CRUD, fixed-amount share matrix, derived center share, working hours) | **Done** | Verified by `stage01-core.spec.ts`, `tests/db/core.test.ts`, `tests/unit/working-hours.test.ts`. |
| §5.4 | Appointments & Calendar (day/week, overlap exclusion, conflict suggestions, client-overlap warning, recurrence, reschedule/cancel) | **Partial** | Core calendar works (`stage02-calendar.spec.ts`, `tests/db/appointments.test.ts`). **Gaps:** (1) `calendar/page.tsx` loads only `pageSize: 100` clients in the new-appointment drawer (breaks when >100 clients exist); (2) `validDate` only checks regex `/^\d{4}-\d{2}-\d{2}$/` so `9999-99-99` throws `RangeError` (and `spec` param crashes `.split` if repeated); (3) No client search/picker inside the appointment drawer for large client lists. |
| §5.5 | Attendance & Attendance Report (atomic `mark_attended`, `undo_attendance`, `mark_no_show`, ledger, payments, attendance report) | **Partial** | Atomic money/attendance SQL functions, snapshots, append-only ledger, and concurrency are solid (`tests/db/billing.test.ts` 12/12, `stage03-attendance.spec.ts`, `stage08-journeys.spec.ts`). **Gap:** PRD §5.5 requires an **Attendance report** (by day, by specialist, by client: attended / no-show / cancelled counts and rates) — currently **Missing**. |
| §5.6 | Assessments (IQ test, result summary, report text, private R2 upload/serve) | **Done** | Verified by `stage05-timeline-assessments.spec.ts`, `stage05-security.spec.ts`, `stage11-security.spec.ts`. |
| §5.7 | Weekly Follow-up (Saturday week, statuses, notes, `tel:` & `wa.me` links, template, counters, filters) | **Partial** | Core flow works (`stage04-followups.spec.ts`, `tests/db/followups.test.ts`). **Bugs:** (1) Specialist filter `<Select name="specialistId">` inside `<form method="get">` has no submit button and no `onChange` submit, so filtering by specialist does nothing; (2) Malformed `week` param like `9999-99-99` crashes `cairoLocalToInstant`; (3) No date-range / malformed-param hardening. |
| §5.8 | Finance Views & Specialist Statements (daily cash, revenue report, debts/credits, statements, payouts, print, CSV) | **Broken / Partial** | Core flow works (`stage06-finance.spec.ts`, `tests/db/finance.test.ts`). **Bugs:** (1) `getDailyCash` double-counts refunds in `total` (`total` adds refunds then subtracts once, so `total` disagrees with `byMethod` whenever a refund occurs); (2) `getDailyCash`, `getRevenueReport`, `getSpecialistStatement` use `lte(toExclusive)` instead of `lt(toExclusive)` (boundary double-count at `00:00:00` next day); (3) Specialist statement custom-range `<form>` omits `<input type="hidden" name="range" value="custom" />`, so submitting a custom range resets to `month`; (4) Topbar "تسجيل دفعة" links to `/finance?newPayment=1` and Dashboard links to `/finance`, neither opens a quick-payment dialog; (5) Aggregations happen in JS loops instead of SQL `SUM`/`GROUP BY`. |
| §5.9 | Dashboard (today's appointments, pending follow-ups, today's cash, owing/low-balance, quick actions) | **Partial** | Verified by `stage07-dashboard.spec.ts`. **Gaps:** (1) Dead query `getOngoingLinkSpecialistNames` called and discarded (`void names`) on every load; (2) Quick action "تسجيل دفعة" navigates to `/finance` without opening a payment modal. |
| §5.10 | Audit Log, Settings, Global Search | **Partial** | Verified by `stage07-dashboard.spec.ts`, `stage04-followups.spec.ts`. **Gaps:** (1) Audit log has no optional date-range filter; (2) Physical CSS `style={{ textAlign: "right" }}` used in `audit/page.tsx`, `settings/page.tsx`, and `app-shell.tsx` instead of logical `text-start`; (3) Dead files `src/app/(app)/section-stub.tsx` and `hello.ts` remain. |
| Infra | Custom 404/error pages, Security Headers, Security Suite, `DEPLOY.md` / `README.md` | **Done** | Verified by `stage09-resilience.spec.ts`, `stage11-security.spec.ts`, `tests/security/route-inventory.test.ts`, `secret-scan`. Note: `stage09-resilience.spec.ts` relies on `/calendar?date=9999-99-99` throwing to test the error boundary — once R2 hardens calendar dates, that test must use a dedicated safe error-boundary trigger or mock. |
| Staff | Staff accounts & `staff:create` script | **Missing** | No `scripts/create-staff.ts` or `npm run staff:create` / `staff:reset-password` yet (planned for R5). |

## 3. Prioritized Fix List — Final Round 2 Status

1. **P0 (Stage R2) — DONE:** Fixed timeline `types` array crash, implemented SQL-level optional Cairo date bounds in `getClientTimeline`, added optional date inputs, Clear button, presets, active-filter chip, Arabic `from > to` validation, and hardened date/param parsing across calendar, follow-ups, finance, statements, and audit log (with `lt(toExclusive)` fix).
2. **P0 (Stage R3) — DONE:** Fixed `getDailyCash` refund total bug (with DB test); fixed specialist statement custom-range missing hidden `range=custom` input; fixed follow-ups specialist filter auto-submit; implemented PRD §5.5 **Attendance Report** tab in Finance; wired `QuickPaymentDialog` for `/finance?newPayment=1` & Dashboard; added authenticated `/api/clients/search` for >100 clients in appointment drawer; fixed `heading-order` axe issue & replaced physical `textAlign: "right"` with logical `text-start`.
3. **P1 (Stage R4) — DONE:** Redesigned Client Timeline ("المسار") with 3 views (HTML/CSS Swimlanes default, lazy `@dagrejs/dagre` Mind Map, cursor-paginated List), compact summary strip, month clustering, interactive icon+shape+color legend, consistent details panel, and automated zero-overlap + RTL axis + visual verification at 1280px & 390px.
4. **P1 (Stage R5) — DONE:** Built `npm run staff:create` and `npm run staff:reset-password` with production guard, provisioned Reception 1 & Reception 2 on `dev` (saved to gitignored `.local/STAFF_CREDENTIALS.txt`), documented production commands in `DEPLOY.md`, verified simultaneous dual-staff sign-in & deleted-user rejection in E2E.
5. **P2 (Stage R6) — DONE:** Removed dead code (`section-stub.tsx`, unused dashboard queries, duplicate time/money helpers), extracted calendar queries, split `finance/page.tsx`, added `src/lib/arabic.ts`, verified 0 circular imports & 0 reconciliation drift, updated `AGENTS.md`.
6. **P2 (Stage R7) — DONE:** Seeded Neon `perf` branch (3k clients, 40k appointments, 30k real `mark_attended` sessions, 3 heavy clients), added migration `0010` (Arabic-normalized GIN trigram search + 7 composite/partial indexes), moved revenue/statement totals to SQL, memoized `getStaffUser()` with React `cache()`, built `perf:*` scripts + `.github/workflows/perf.yml`, documented measured vs budget in `docs/PERFORMANCE.md`.

**Remaining items (owner-only, in `docs/BLOCKERS.md`):** Cloudflare R2/Hyperdrive IDs, production secrets, production migration + staff creation, Neon trusted domain, Workers Builds setup, and Neon cold-start / scale-to-zero preference.
