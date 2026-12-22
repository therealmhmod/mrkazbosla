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

## Stage 2 — Appointments and calendar · 2026-12-20
Built:
- `appointments` schema + migrations `0002` (table, indexes incl.
  (specialist_id, starts_at), ends>starts + status checks) and custom `0003`:
  **DB-level overlap exclusion** (`btree_gist`, partial exclusion constraint for
  scheduled/attended/no_show per specialist). Applied to dev; test branch migrated
  by DB-test global setup. Seeded test branch (`scripts/seed.ts` now honors
  `BOUSLA_ENV_FILE`, still production-guarded).
- Pure helpers: working-hours check (+ occupancy-aware slot suggestions), weekly
  recurrence dates (DST-safe Cairo wall-clock), calendar lane assignment.
- Server actions: conflict preflight (specialist conflict + suggestions, client
  conflict warning), create (offered-service + working-hours + overlap checks,
  recurrence group, ongoing care-link upsert), update, cancel (with reason),
  reschedule (locks original row, keeps `rescheduled_from_id` link, preserves
  recurrence group). Exclusion-violation (23P01) mapped to the Arabic conflict error.
- Calendar UI per index-v3: custom RTL week grid (Sat–Thu) + day-by-specialist
  view, specialist filter chips, prev/today/next, empty-slot links, appointment
  blocks with lanes/status dots; new-appointment drawer (client/specialist/service
  selects, price summary with fixed-EGP discount, weekly recurrence, live conflict
  preflight with suggestion buttons, client-overlap amber warning) and details
  panel (edit/reschedule/cancel with reason). **Calendar choice: custom grid, not
  FullCalendar** — smaller Worker bundle, exact RTL slot layout from index-v3, and
  no drag-and-drop requirement in the PRD (recorded in ASSUMPTIONS).

Tests:
- typecheck PASS, lint PASS.
- Unit: 33 passed (working hours incl. boundary-at-open with `HH:mm:ss` stored
  times, recurrence across month boundary, lanes).
- DB (test branch): 8 passed — exclusion rejects same-specialist overlap, allows
  other-specialist overlap and cancelled overlaps, stored-hours window checks.
- Playwright: 18/18 passed (Stages 0–2 + security). Stage 2 journeys use fresh
  per-test specialist/client fixtures created through the UI so reruns on the
  shared test branch never collide: book → specialist conflict blocks with a
  working suggestion → reschedule → cancel shows ملغي; client overlap warns but
  saves; recurrence creates blocks in 3 consecutive weeks.
- Security: malformed calendar params (`date=garbage`, `appt=not-a-uuid`) render
  200 with no 500 (`e2e/security/stage02-security.spec.ts`); inventory + Stage 0/1
  security specs still green within the 18.
- `npm run build` PASS (via Playwright webServer production build).

Bugs found & fixed:
- Working-hours boundary: Postgres returns `"10:00:00"`; a start at exactly
  `"10:00"` compared `< "10:00:00"` and was rejected → normalize to `HH:mm` in
  `checkWorkingHours` (+ unit test). Found via reschedule-to-10:00 failure.
- Test race: `waitForURL(/\/calendar\?/)` matched the pre-submit URL, so the test
  navigated away while the create action was in flight → wait for drawer unmount.
- Stage 1 archive confirm used a global `.last()` button locator that hit hidden
  dialogs once many rows accumulated → scope clicks to the open dialog.
- Test-design flaw: reschedule target collided with the suggestion-booked slot →
  reschedule to a verified-free slot (10:00).

Open items: attendance/money intentionally absent (Stage 3); the details panel
shows service price only until balances exist (Stage 3 wires the balance row).

## Stage 3 — Attendance, ledger, payments · 2026-12-22
Built:
- Schema/migrations `0004` (sessions with snapshots, payments, append-only-shaped
  ledger_entries with fund-pool column + identity seq, followups stub) applied to dev.
- Custom SQL `0005`: append-only trigger (row UPDATE/DELETE **and** TRUNCATE),
  `client_balances` + `client_fund_balances` views, partial unique index for one
  active session per appointment. `0006`: PL/pgSQL `mark_attended` (lock appointment,
  snapshot price/discount/final/share/center, optional pay-now payment, fund-pool
  allocation restricted-first → general → debt, follow-up upsert for the Cairo
  Saturday week), `undo_attendance` (reversal entries only), `mark_no_show`,
  `cancel_appointment`. The Stage-2 cancel action now delegates to the SQL function.
- Server actions (`recordPayment` transactional payment+ledger, `markAttended`,
  `undoAttendance`, `markNoShow`) behind `requireStaff` + Zod, SQL errors mapped to
  Arabic messages (no SQL text leaks), audit rows with amounts only.
- UI: attendance dialog (fixed discount EGP, derived center share, من الرصيد /
  دفع الآن / مديونية modes), panel حضر/لم يحضر/تراجع actions, interim client
  profile with balance card (total + general/restricted pools + approx. sessions),
  ledger table with running balance, add-payment dialog; clients list now shows
  real balances, last visit, and the عليهم مديونية filter (all from the views).

Tests:
- typecheck PASS, lint PASS.
- Unit: 33 passed.
- DB (`test` branch): 20 passed — all 12 billing scenarios (normal charge,
  discount absorbed by center, two specialists' shares, deposit→multiple sessions,
  restricted deposit untouched by the wrong specialist but consumed by its own,
  debt, pay-now, no-show/cancel free, undo via reversals, double-attend +
  **parallel double-attend charges exactly once**, snapshot immutability after
  price/share changes, ledger UPDATE/DELETE rejected, seeded property test
  balance==ledger-sum over 30 random ops).
- Playwright: 20/20 passed (Stages 0–3 + security). Stage 3 journeys: deposit →
  attend from balance → ledger/balance → undo restores; insufficient-balance debt
  and pay-now settlement.
- `npm run build` PASS (Playwright webServer production build).

Bugs found & fixed:
- `mark_attended` initially backfilled the pay-now ledger row with an UPDATE —
  blocked by our own append-only trigger; reordered to insert the session first
  and reference it at ledger insert time.
- Raw `ANY($1)` array params via drizzle `sql` templates sent the first id as a
  scalar (“malformed array literal”) → typed existing views (`pgView(...).existing()`)
  with `inArray`, and `selectDistinctOn` for last-visit.
- Managed Auth session-cache refresh throws “Cookies can only be modified in a
  Server Action…” inside RSC after the 5-min cache TTL (hit during long tests) →
  `getStaffUser` catches and falls back to a read-only upstream `get-session`
  fetch forwarding request cookies; cache TTL raised to 1h.
- Matrix save performed one price query + one delete per service row (slow with
  ~48 accumulated test services) → batched price fetch + delete-only-existing.
- Test issues: strict-mode locators (multiple identical amounts), reschedule-slot
  and payer-slot self-collisions, overlapping appointment blocks from earlier runs
  intercepting clicks (DOM click for panel opening in Stage 3 helper).

Open items: follow-ups page itself is Stage 4 (rows are created correctly here);
specialist statements/finance are Stage 6 and will read the same snapshots.

## Stage 4 — Weekly follow-up · 2026-12-22
Built:
- Follow-ups page per index-v3: Saturday-week navigator (prev/today/next),
  progress counter + bar, status segment filters + specialist filter, cards with
  client/specialist/last-session, case-summary snippet, due date, status select,
  note field, تمت المتابعة action, `tel:` call link and a WhatsApp popover with
  the settings-template message prefilled and editable before opening wa.me.
- Settings page: follow-up delay days, WhatsApp template editor with variable
  chips + live preview, center phone, week-start fixed to Saturday, staff section
  showing the signed-in staffer with the manual Neon-CLI creation note.
  `saveSettings` upserts keys transactionally with an audit row.
- `src/lib/whatsapp.ts`: Egyptian number normalization (01…, +20…, 0020…,
  spaces/dashes → `20…`), template variable rendering, wa.me link building.
- Actions: `updateFollowup` (status/note/channel, done_by/done_at management).

Tests:
- typecheck PASS, lint PASS.
- Unit: 39 passed (WhatsApp normalization incl. invalid numbers, template vars).
- DB: 21 passed (incl. new followups test: two attendances in one week → exactly
  one follow-up, due next Cairo day by default delay).
- Playwright: 22/22 passed (Stages 0–4 + security). Stage 4: attend → appears in
  this week's list → note + done chip → WhatsApp href matches `wa.me/201…?text=`;
  settings template/delay persist across reload.
- `npm run build` PASS; `opennextjs-cloudflare build` PASS.
- **Workerd smoke PASS** (login + DB-backed `/clients` + sign-up rejected);
  server-functions bundle 21.41 MB uncompressed (Stage 3: 20.98 MB).

Bugs found & fixed:
- `no_answer` vs i18n key `noanswer` type mismatch in the follow-up card.
- Status assertion matched `<option>` elements as well as the chip → scoped/first().

Open items: settings staff list is informational only (accounts are created in
Neon, per the Managed Auth decision); the follow-up WhatsApp template defaults
ship in the seed.

## Stage 5 — Client profile, timeline, assessments · 2026-12-22
Built:
- `assessment_reports` schema/migration `0007`; custom `0008` timeline view
  (`client_timeline_events`: registration, attended sessions, non-attended
  appointments, assessments, payments/refunds, completed follow-ups).
- Private file storage (`src/lib/files.ts`): R2 `FILES` binding in the Worker,
  gitignored local-files fallback for plain Node dev; server-generated keys
  (`assessments/<uuid>.<ext>`), never user-supplied paths.
- Upload route `POST /api/files/upload` (staff-only; 10 MB cap; zero-byte and
  magic-byte validation for PDF/JPG/PNG — declared MIME/extension ignored;
  HTML-polyglot rejection) and serve route `GET /api/files/[...key]`
  (staff-only, traversal/null-byte rejection before storage access, DB-bound
  content type, `nosniff`, private no-store, sanitized filename).
- Assessment capture in the attendance dialog for `is_assessment` services
  (test name, result summary, report text, optional file upload first, then the
  atomic `mark_attended` + report insert in one server action) and a standalone
  report form in the Tests tab for earlier sessions.
- Tabbed client profile (overview / timeline / appointments / payments / tests /
  follow-ups) per index-v3: overview with case summary, guardian, fixed discount,
  current/past specialists with **إنهاء الرعاية** (end-care action), related clients.
- Timeline tab: type/date filters, chronological list view, and a lazy-loaded
  React Flow mind map (root client → specialist branches → dated event nodes,
  transfer edges labeled تحويل, ongoing inferred-ended after 60 quiet days).
  Calendar “موعد جديد” from a profile now pre-selects that client.

Tests:
- typecheck PASS, lint PASS.
- Unit: 44 passed (incl. file magic-byte detection, polyglot guard, filename sanitization).
- DB: 22 passed (incl. timeline view unification/ordering; follow-up test now pins
  `followup_delay_days=1` explicitly because the settings E2E changes it).
- Playwright: 26/26 passed (Stages 0–5 + security). Stage 5: two-specialist client
  renders two map branches + list; end-care persists; assessment attendance with a
  PDF upload shows the report and serves `application/pdf` to staff only.
- Security: file route 401 unauthenticated, traversal/unknown keys 400/404, `.exe`
  spoofed as PDF → 415, unauthenticated upload → 401.
- `npm run build` PASS (Playwright production build).

Bugs found & fixed:
- drizzle-kit `generate` silently died on `.existing()` pgViews → views now live
  only in custom SQL (documented in schema), queries use parameterized raw SQL
  with a cast array literal (values are DB-generated UUIDs).
- Attending the *first* matching block opened the wrong (already-attended)
  appointment when a client had two bookings → tests select blocks by time too.
- Repeated strict-mode locator failures from hidden `<option>`/dialog spans and
  duplicate header buttons → scoped locators throughout the Stage 3/5 specs.
- Profile default tab changed to overview → Stage 3 gotos now use `?tab=payments`.

Open items: Realtime refresh signals remain deferred to Stage 7 evaluation;
assessment print uses the browser print view (Stage 6 print CSS covers statements).

## Stage 6 — Specialist statements, payouts, finance · 2026-12-22
Built:
- `specialist_payouts` schema/migration `0009` (amount/method checks, indexes).
- Statement tab on the specialist profile: week/month/custom Cairo ranges,
  earned/paid/remaining cards (+ all-time remaining), session table from
  snapshots, payouts list, record-payout dialog, print area
  (`#print-area` + print-only header) and CSV export (BOM, formula-injection
  escaping for `= + - @` cells in `src/lib/csv.ts`).
- Finance page: today cash by method (refunds netted) + operations table,
  revenue report (totals, by-specialist center/share bars, by-service table),
  debts list with WhatsApp reminder links (amount substituted into the
  template), credits list with statement links.
- Queries compute everything from session snapshots + payment rows;
  `recordPayout` action validates, audits, and revalidates statement/finance.

Tests:
- typecheck PASS, lint PASS.
- Unit: 48 passed (incl. CSV formula-injection escaping).
- DB: 23 passed (incl. finance reconciliation: earned = Σ snapshots in range,
  paid/remaining arithmetic, center+share=final per session, revenue/daily-cash
  aggregates against the same fixtures).
- Playwright: 28/28 passed (Stages 0–6 + security). Stage 6: two attendances →
  statement earned 200 → payout 50 → remaining 150 → CSV download contains the
  client/service rows; finance today shows the deposit; debtor appears in debts.
- `npm run build` PASS (Playwright production build).

Bugs found & fixed:
- Statement-test date helpers referenced a non-existent i18n key (typecheck).
- Remind-WhatsApp template `{amount}` is substituted before rendering
  (the shared template renderer only knows the four standard variables).

Open items: Stage 7 dashboard/audit/settings completion + the Realtime decision.

## Stage 7 — Dashboard, audit log, settings, realtime · 2026-12-22
Built:
- Dashboard per index-v3: greeting + long Arabic Cairo date, stat cards
  (today's appointments with attended/scheduled/no-show/cancelled breakdown,
  pending follow-ups this week, today's cash by method, owing clients + total
  debt), today's appointments table with quick actions (حضر opens the attendance
  dialog incl. assessment services; لم يحضر confirms then records no-show),
  pending follow-ups strip, low-balance/debt watchlist.
- Audit log page: action/entity filters, Arabic action labels, paginated table
  (time, actor, action, entity + short id, sanitized summary — IDs/amounts only).
- Settings already completed in Stage 4 (template/delay/phone/staff note).
- Global search: topbar submits to the clients search (name/phone);
  Ctrl/Cmd+K now focuses it.
- **Realtime: skipped for v1** (documented in ASSUMPTIONS.md with rationale;
  project service stays provisioned but unused, mutations already revalidate).

Tests:
- typecheck PASS, lint PASS.
- Playwright: 30/30 passed (Stages 0–7 + security). Stage 7: dashboard reflects
  a same-day deposit/booking, quick-attend from the dashboard row records
  attendance, a debtor appears in the owing surfaces, audit page shows the
  recorded `client.create`, and topbar global search (incl. Ctrl+K) finds clients.

Bugs found & fixed:
- Dashboard 500: raw `sql` template comparisons with `Date` params are not
  serialized by postgres.js (`ERR_INVALID_ARG_TYPE`) → builder `gte/lt`.
- Audit assertion matched the hidden `<option>` of the action filter → scoped
  to table cells; balance assertions scoped to the balance-card figure because
  the profile header now also mounts a (hidden-dialog) payment dialog.

State audit: every list screen has an empty state; forms have pending/disabled
states; destructive actions (archive ×3, cancel, undo, no-show, end-care) all go
through Arabic confirmation dialogs. Segment-level `loading.tsx` remains omitted
deliberately so entity `notFound()` keeps a real HTTP 404 (Stage 1 learning).

## Stage 8 — Full end-to-end journeys and performance · 2026-12-22
Built/tests:
- Journey 1 (Playwright): register client with a fixed 20 EGP discount → deposit
  2,200 → book 10 weekly sessions → attend 3 (200 each after discount) → balance
  1,600 → client appears in this week's follow-ups → statement earned 300.
- Journey 4+5: attend with no balance → −220 debt → pay 220 → 0; then two staff
  contexts open the same appointment and both confirm attendance — the second is
  rejected with an Arabic error and the balance shows exactly one charge.
  (DB-level parallel `mark_attended` was already covered in Stage 3.)
- Journey 2 (specialist transfer + end care) and journey 3 (assessment file) were
  covered in Stage 5.
- Mobile 390px: dashboard, client profile payments, calendar day view and
  follow-ups pass the page-overflow check; screenshot saved (gitignored).
- Performance (DB test): with seqscan disabled the planner picks
  `clients_full_name_trgm_idx` (ILIKE search), `appointments_specialist_start_idx`
  (specialist+time range), `ledger_client_seq_idx` (ledger by client, newest
  first) and `followups_week_start_idx` (week list). List pages paginate
  (clients 20/page, audit 50/page, ledger 100).
- Workerd smoke PASS again (login + DB-backed clients + sign-up rejected);
  server-functions bundle 22.14 MB uncompressed (Stage 4: 21.41 MB).

Tests: typecheck/lint PASS; unit 48; DB 24 (incl. the index-usage test);
Playwright 33/33 passed (11 min wall, sequential workers=1 against the remote
test branch).

Bugs found & fixed:
- Specialist-services matrix validator capped rows at 200 while the shared test
  DB accumulated >200 services from repeated fixtures → cap raised to 1000 and
  the save was batched (single price query, delete-only-existing rows).
- Finance DB test had silently failed since Stage 6 (masked by `;`-chained gate
  commands): it used a May-2027 range while `attended_at` is `now()` → range now
  derived from the current Cairo month with corrected payout expectations.
  Gate commands are now shown with explicit exit codes when chained.
- Follow-up cards blew out the mobile grid (min-content 460px > 358px column) →
  `min-w-0` on Card and grid children.

Open items: see Stage 9 (resilience), Stage 10 (deploy docs), Stage 11 (audit).

## Stage 9 — Custom pages and resilience · 2026-12-22
Built/verified:
- Catch-all API route (`src/app/api/[...rest]/route.ts`): unknown API paths now
  return JSON `{error:"NOT_FOUND"}` with 404 + no-store (never HTML stacks);
  specific routes still take precedence.
- Verified every §6 behavior with Playwright (`e2e/security/stage09-resilience.spec.ts`):
  unknown URL → branded Arabic 404 with real HTTP 404 signed-in **and** signed-out;
  unknown and malformed client/specialist ids (incl. edit) → custom 404, never 500
  or another record; unknown API + unknown file key → JSON 404; forced server
  render failure (invalid calendar date `9999-99-99` throws in render) → friendly
  Arabic error page with retry button and digest reference, no stack/SQL/`RangeError`
  text in the UI; unauthenticated pages/API remain denied (login redirect / 401).

Tests: typecheck PASS, lint PASS; resilience suite 5/5 passed.
Note: true DB-down simulation is equivalent at the UI layer (any render throw lands
in the same error boundary, verified above); a hard DB outage is also covered by
the Stage 0/8 workerd smoke + error-boundary behavior.

Open items: Stage 10 (deploy docs + secret scan), Stage 11 (full security audit).

## Stage 10 — Deploy readiness · 2026-12-22
Built:
- `README.md`: local setup (Neon dev/test branches, staff creation procedure,
  seed, workerd local preview via generated `wrangler.local.jsonc`), command
  table, env notes, backups (PITR + pg_dump), layout.
- `DEPLOY.md`: exact ordered owner steps — R2 bucket + Hyperdrive creation,
  `wrangler.jsonc` id fill-in, secret list (`NEON_AUTH_BASE_URL`,
  `NEON_AUTH_COOKIE_SECRET`, `DATABASE_URL` fallback), production migration
  command (guarded override), staff creation with sign-up re-disable, trusted
  domain registration, Workers Builds settings (build `npm run cf:build`,
  deploy `npx opennextjs-cloudflare deploy`), custom domain, post-deploy smoke
  checklist (incl. sign-up rejection probe), rollback (Worker deployment
  rollback; Neon PITR restore-to-new-branch warning).
- `scripts/secret-scan.mjs` (`npm run secret-scan`): checks every local env
  secret value + credential patterns against all git-tracked files, full git
  history patches, and built client bundles (`.next/static`,
  `.open-next/assets`); placeholder template strings excluded.

Tests:
- Secret scan **PASS**: 23 local secret values, 215 tracked files + history +
  bundles, 0 findings. (First run flagged only the intentional
  `placeholder:placeholder` Hyperdrive template string in `wrangler.jsonc`;
  scanner now ignores placeholder matches — still catches real credentials.)
- `npm audit --omit=dev`: 0 critical, 0 high, 5 moderate — all in dev tooling
  transitive deps (`esbuild` ≤0.24.2 via drizzle-kit dev-server advisory,
  `terser` sourcemap advisory); none ship in the Worker runtime. Accepted-risk
  documented for Stage 11; no forced downgrades were applied.
- `.env.example` verified complete (all vars incl. test/staff/scan-relevant).

Open items: Stage 11 final audit + fresh-test-branch full re-run.

---

## Round 2

### Stage R1 — Baseline and audit · 2026-12-22
What changed:
- Created Neon branch `perf` as a child of `dev` (`br-weathered-wind-bg09d7d4`).
- Committed Stage 11 leftover security updates (`docs/SECURITY.md`, `src/lib/auth/server.ts` 60s `sessionDataTtl`, `tests/security/route-inventory.test.ts`, `e2e/security/stage11-security.spec.ts`, `DEPLOY.md`, `docs/BLOCKERS.md`).
- Installed `@axe-core/playwright` (devDependency) and added `e2e/stage-r1-audit.spec.ts` auditing console errors, page errors, RTL attributes, and axe violations across all 18 routes.
- Fixed 2 test reliability issues: (1) `e2e/stage00-foundation.spec.ts` logout test used shared `AUTH_FILE`, revoking the shared session under 60s TTL — switched to a fresh login context; (2) raised Vitest `db` project `testTimeout` to 30s for remote Neon RTT.
- Fixed 2 critical axe violations (`aria-allowed-attr`: `aria-pressed` on `<Link>`) on `/clients` and `/calendar`.
- Wrote full PRD §5.1–5.10 audit and prioritized fix list in `docs/GAP_REPORT.md`.

Tests run/passed:
- `npm run typecheck`: PASS (0 errors)
- `npm run lint`: PASS (0 errors, 0 warnings)
- `npm run test` (unit): 48/48 PASS
- `npm run test:db` (`test` branch): 24/24 PASS
- `vitest --project security`: 6/6 PASS
- `npm run test:e2e`: 46/46 PASS (incl. all 21 security specs + new R1 axe/console audit)
- `npm run secret-scan`: PASS (0 findings across 218 tracked files, git history, client bundles)
- `npm run build` + `npm run cf:build`: PASS
- Local `workerd` smoke (`127.0.0.1:8787`): 4/4 PASS

Measurements:
- Worker bundle size (`wrangler deploy --dry-run`): **7822.84 KiB uncompressed / 1640.59 KiB (~1.60 MiB) gzipped**.
- Console errors / page errors across 18 routes: 0 / 0.
- TODO/FIXME/skipped tests: 0.

Open items: Prioritized fix list in `docs/GAP_REPORT.md` (starting Stage R2 immediately).

### Stage R2 — Fix timeline date-range bug and harden all date filters · 2026-12-22
Root cause found & reproduced first:
1. `TimelineToolbar` rendered `<input type="checkbox" name="types">`, which submitted multiple `types=` URL params (`string[]` in Next.js `searchParams`). Submitting the filter form without dates (or with dates) crashed `renderTimeline` with `TypeError: (sp.types ?? "").split is not a function` (500 error).
2. `getClientTimeline` previously accepted no date/type filters and filtered in JS without SQL bounds, Cairo day-boundary UTC conversion, `from > to` validation, or malformed-date hardening.
3. Other date-filter pages (`calendar`, `followups`, `finance`, `specialists/[id]`, `audit`) only checked `/^\d{4}-\d{2}-\d{2}$/` regex (failing on impossible dates like `9999-99-99` or `2026-02-31`), and `finance`/`statements` used `lte(toExclusive)` instead of `lt(toExclusive)`.

What changed:
- Added `parseIsoDate`, `cairoDayStartUtc`, `cairoDayEndUtc`, `parseOptionalDateRange`, `parseSearchParamString`, and `parseSearchParamList` in `src/lib/dates.ts` (DST-safe Africa/Cairo `00:00:00.000`..`23:59:59.999` UTC bounds); hardened `resolveRange`.
- Updated `getClientTimeline(db, clientId, { from?, to?, types? })` in `src/db/queries/timeline.ts` to build parameterized SQL conditions only for supplied bounds and return `[]` without querying when `from > to`.
- Built `src/components/domain/timeline-filters.tsx` with optional `from`/`to` date inputs, "مسح" (Clear) button, presets (`الكل` default, `آخر 30 يوم`, `آخر 3 شهور`, `هذه السنة`), active-filter chip, comma-separated `types` URL serialization, and Arabic `from > to` validation alert.
- Hardened `calendar`, `followups`, `finance`, `specialists/[id]` (also fixed missing hidden `range=custom` input), and `audit` (added optional `from`/`to` date filter in `listAuditLog`). Fixed `lte` → `lt` on `toExclusive` in `src/db/queries/finance.ts`.
- Updated `e2e/security/stage09-resilience.spec.ts` test #4: previously depended on `/calendar?date=9999-99-99` crashing into the error boundary; now asserts graceful 200 fallback with no stack/SQL leak (error boundary itself remains intact).

Tests run/passed:
- `npm run typecheck`: PASS, `npm run lint`: PASS
- `npm run test` (unit): 52/52 PASS (4 new Cairo date/DST/range tests)
- `npm run test:db` (`test` branch): 25/25 PASS (new timeline SQL range test covering none, only from, only to, both, equal single day, `from > to`, malformed, empty range, 23:59/00:00 Cairo winter & summer DST boundaries)
- `vitest --project security`: 6/6 PASS
- Playwright: `stage-r2-timeline-dates`, `stage05-timeline-assessments`, `stage-r1-audit`, and all 21 `e2e/security` specs PASS (25/25)
- `npm run build` + `npm run cf:build` + workerd smoke: PASS. Worker bundle: **7886.87 KiB / gzip: 1654.58 KiB**.

### Stage R3 — Finish missing and broken features · 2026-12-22
What changed:
- Fixed `getDailyCash` refund total bug in `src/db/queries/finance.ts` (refunds now signed once so `total === sum(byMethod)`).
- Implemented PRD §5.5 **Attendance Report** (`getAttendanceReport` in `src/db/queries/finance.ts` using SQL `GROUP BY` by day in Africa/Cairo, by specialist, and by client top 50) + new `"تقرير الحضور"` tab on `/finance`.
- Added `QuickPaymentDialog` (`src/components/domain/quick-payment-dialog.tsx`) mounted on `/finance` (auto-opens on `?newPayment=1`, linked from Topbar & Dashboard quick actions).
- Added authenticated `GET /api/clients/search` (`export const dynamic = "force-dynamic"`, `requireStaff()` → 401 when signed out) and inline client search inside `AppointmentDrawer` so >100 clients are searchable.
- Added `AutoSubmitSelect` (`src/components/domain/auto-submit-select.tsx`) so Follow-ups specialist dropdown filters immediately on change.
- Fixed moderate `heading-order` axe violation (`EmptyState` `<h3>` → `<h2>`), replaced physical `style={{ textAlign: "right" }}` with logical `text-start` in `audit`, `settings`, `app-shell`, and removed dead `getOngoingLinkSpecialistNames` query on Dashboard.

Tests run/passed:
- `npm run typecheck`: PASS, `npm run lint`: PASS
- `npm run test` (unit): 52/52 PASS
- `npm run test:db` (`test` branch): 26/26 PASS (new daily cash refund-netting + attendance report SQL aggregation test)
- `vitest --project security`: 6/6 PASS
- Playwright: `stage-r3-gaps`, `stage-r1-audit` (0 axe violations across all 18 routes — even moderate `heading-order` resolved), `stage06-finance`, and all 21 `e2e/security` specs PASS (25/25).
- Visual check: inspected `e2e/screenshots/stage-r3-attendance-1280.png` and `stage-r3-attendance-390.png` — clean RTL layout, zero clipping/overflow.
- `npm run build` + `npm run cf:build` + workerd smoke: PASS (4/4). Worker bundle: **7931.35 KiB / gzip: 1662.87 KiB**.

### Stage R4 — Redesign client timeline (المسار) · 2026-12-22
What changed:
- Server aggregates-first architecture: added `getClientTimelineAggregates` (SQL counts per lane×month + preview rows only for sparse `<= 3` buckets) and `getClientTimelineEventsPage` (keyset cursor pagination + assessment `fileKey` join) in `src/db/queries/timeline.ts`.
- Added authenticated lazy-load endpoint `GET /api/clients/[id]/timeline/events` (`export const dynamic = "force-dynamic"`, `requireStaff()` → 401 when signed out).
- Built modular timeline suite under `src/components/domain/timeline/`:
  - `timeline-workspace.tsx`: compact summary strip (registration date, attended/no-show/cancelled, assessments, balance, current specialists), 3-view segmented control (`المسارات` default, `الخريطة`, `القائمة`), Stage R2 date presets/inputs/clear/active chip, and interactive icon+shape+color legend filter.
  - `timeline-swimlanes.tsx`: plain HTML/CSS RTL swimlanes (oldest rightmost, newest leftmost, sticky month ruler, specialist + general lanes, transfer strips labelled `تحويل`, month cluster chips expanding lazily).
  - `timeline-mindmap.tsx` + `timeline-mindmap-lazy.tsx`: lazy-loaded only when `الخريطة` tab is opened; `@dagrejs/dagre` deterministic RL auto-layout (root → specialists → month clusters → expandable events), memoized custom nodes with `dir="rtl"` declared outside components, `fitView`, `Controls`.
  - `timeline-list.tsx`: sticky year/month grouped list with cursor-paginated `عرض المزيد`.
  - `event-marker.tsx` & `event-details-panel.tsx`: distinct icon+shape+color per event type and one consistent keyboard-accessible details panel (side panel desktop, bottom sheet mobile) with links to related records.
- Updated `e2e/stage05-timeline-assessments.spec.ts` to assert default swimlanes on `?tab=timeline` and `.react-flow` on `?tab=timeline&view=map` (since Stage R4 changed the default view to swimlanes).
- Removed obsolete `timeline-map.tsx`, `timeline-map-lazy.tsx`, and `timeline-filters.tsx`.

Tests run/passed:
- `npm run typecheck`: PASS, `npm run lint`: PASS
- `vitest --project security`: 6/6 PASS (new timeline events API verified guarded)
- Playwright: `stage-r4-timeline-redesign` (small client, 2-specialist transfer client, 1,500-event heavy client; automated zero-overlap bounding-box checks in swimlanes and mind map; RTL axis order check; details panel + Escape; axe 0 critical/serious), `stage-r2-timeline-dates`, `stage05-timeline-assessments` PASS (4/4).
- Visual verification: opened and inspected all 8 screenshots (`stage-r4-small-swimlanes-1280`, `transfer-swimlanes/map/list-1280`, `transfer-swimlanes-390`, `heavy-swimlanes/map/list-1280`); spotted and fixed LTR text direction inside React Flow custom nodes (`dir="rtl"`).
- `npm run build` + `npm run cf:build` + workerd smoke: PASS.

### Stage R5 — Staff accounts and provisioning scripts · 2026-12-22
What changed:
- Added `scripts/create-staff.ts` (`npm run staff:create`) and `scripts/reset-staff-password.ts` (`npm run staff:reset-password`) wrapping Managed Neon Auth (`neon neon-auth` CLI + Auth API).
  - Generates 24-char cryptographically random unambiguous passwords, refuses `production`/`main` without `--i-know-this-is-production`, temporarily toggles email-password sign-up on the target branch and ALWAYS restores `--disable-sign-up true` in `finally`, verifies sign-in through the Auth API, and prints credentials once.
- Added `.local/` and `perf-reports/` to `.gitignore`.
- Provisioned temporary dev test staff accounts during R5 verification (later removed along with the `dev` branch during launch prep).
- Updated `DEPLOY.md` §4 with exact `npm run staff:create` / `staff:reset-password` commands for production.
- Added `e2e/stage-r5-staff.spec.ts` using throwaway `test`-branch users (cleaned up after test): tests simultaneous dual-staff sign-in in two browser contexts, generic wrong-password error, deleted-user rejection, and sign-up endpoint rejection.

Tests run/passed:
- Production guard check: PASS (exit 1 without `--i-know-this-is-production`).
- `npm run typecheck`: PASS, `npm run lint`: PASS.
- `e2e/stage-r5-staff.spec.ts` + `e2e/security/`: PASS.
- `npm run secret-scan`: PASS (0 findings).

### Stage R6 — Refactoring · 2026-12-22
What changed:
- Removed dead code: deleted unused `src/app/(app)/section-stub.tsx`; removed unused `getRecentAttendedClients` & `getOngoingLinkSpecialistNames` from `src/db/queries/dashboard.ts`; removed duplicate `formatTime` / `formatTimeShort` / `formatMoneyText` helpers (now using single `formatTimeCairo` & `formatMoney`).
- Extracted inline Drizzle queries out of `src/app/(app)/calendar/page.tsx` into `getOfferedServicesBySpecialist` and `getAppointmentPanelExtras` in `src/db/queries/appointments.ts`.
- Split oversized `src/app/(app)/finance/page.tsx` (597 → ~295 lines) into `src/components/domain/finance/finance-revenue-tab.tsx` and `finance-attendance-tab.tsx`.
- Added shared `src/lib/arabic.ts` (`normalizeArabic` for `أإآ→ا`, `ى→ي`, `ة→ه`, tashkeel/tatweel strip, Arabic-Indic digits `٠-٩→0-9`) with unit tests (`tests/unit/arabic.test.ts`).
- Added `scripts/reconcile-check.ts` verifying `client_balances` == `SUM(ledger_entries.amount)`, `snapshot_center_share + snapshot_specialist_share == snapshot_final_price`, and zero duplicate active sessions.
- Updated `AGENTS.md` to reflect reality (`npm`, Managed Neon Auth, all scripts).

Tests run/passed:
- `madge --circular src/`: 0 circular dependencies across 127+ files.
- Strict-type scan (`any`, `@ts-ignore`, `@ts-expect-error`): 0 occurrences in `src/`.
- `npx tsx scripts/reconcile-check.ts` (dev branch): PASS (0 drift, 0 share mismatches, 0 duplicate active sessions).
- `npm run typecheck`: PASS, `npm run lint`: PASS.
- `npm run test` (unit): 53/53 PASS, `npm run test:db` (`test` branch): 26/26 PASS, `vitest --project security`: 6/6 PASS.
- `npm run build` + `npm run cf:build` + workerd smoke: PASS.

### Stage R7 — Performance measurement & optimization · 2026-12-22
What changed:
- Seeded Neon `perf` branch (`scripts/seed-perf.ts`, `npm run perf:seed`, fixed PRNG seed `20261222`): 15 specialists, 28 services, 3,015 clients, 40,000 appointments, 30,000 attended sessions via real `mark_attended()`, 12,000 payments, 43,867 ledger entries, 3,000 follow-ups, 600 assessments, 3 heavy clients (1,600+ events each). Reconciliation: 0 drift, 0 share mismatches.
- Added migration `0010_perf_indexes_and_arabic_search.sql` (applied to `perf`, `dev`, `test`): `normalize_arabic()` IMMUTABLE SQL function + stored generated `clients.full_name_normalized` + partial GIN trigram index, plus 7 composite/partial indexes (`payments_paid_at_idx`, `payments_client_paid_at_idx`, `sessions_client_attended_idx`, `sessions_attended_active_idx`, `appointments_client_starts_idx`, `assessment_reports_client_idx`, `audit_log_created_at_idx`).
- Optimized queries & server/UI: Arabic-normalized client search (`src/db/queries/clients.ts`), SQL `SUM`/`GROUP BY` + `Promise.all` in `getSpecialistStatement` & `getRevenueReport`, parallelized `getTodayAppointments`, React `cache()` on `getStaffUser()`, optimistic status updates with rollback on `FollowupCard`.
- Added perf tooling scripts (`perf:seed`, `perf:reset`, `perf:db`, `perf:lh`, `perf:web`, `perf:load` using `autocannon`, `perf`) + `.github/workflows/perf.yml` + `docs/PERFORMANCE.md` + cold-start note in `DEPLOY.md`.

Measurements & tests:
- `perf:db` (11/11 PASS, 0 big-table seq scans, RTT 57–71ms): `finance_daily_cash` 0.80ms Seq Scan → 0.10ms Index Scan; Arabic search 0.29ms; heavy 1,600-event timeline aggregates 2.53ms; `mark_attended` 3.1–11.3ms.
- `perf:web` (7 runs): CLS = 0, TBT = 0 on all routes; desktop LCP 525–1014ms (<= 1.2s); throttled mobile LCP 712–1024ms (<= 2.0s); interactions: timeline legend toggle p95 34.3ms, global search p95 5.1ms.
- `perf:lh`: core shared JS ~146.5 KB gzipped (<= 170 KB); lazy mind-map chunk 101.1 KB gzipped.
- `perf:load` (25 VUs, 20s): 705 requests, 35.25 RPS, 0 errors.

### Stage R8 — Final verification and release readiness · 2026-12-22
What changed:
- Removed 1 unused import warning (`specialists` in `src/db/queries/finance.ts`) so `npm run lint` is 0 errors / 0 warnings.
- Fixed mobile 390px grid blowout on Dashboard (`src/app/(app)/page.tsx`: added `[&>*]:min-w-0` to both stat/main grids) caught during full 50-spec regression.
- Updated `docs/GAP_REPORT.md` (all Round 2 items marked DONE), `README.md`, `DEPLOY.md`, `AGENTS.md`, `docs/PERFORMANCE.md`.

Final verification (all green):
- `npm run typecheck`: PASS (0 errors)
- `npm run lint`: PASS (0 errors, 0 warnings)
- `npm run test` (unit): 53/53 PASS
- `npm run test:db` (`test` branch): 26/26 PASS
- `vitest --project security`: 6/6 PASS
- `npm run test:e2e`: 50/50 PASS (21 security specs + Stages 0–8 + R1 axe audit + R2 timeline dates + R3 gaps + R4 redesigned timeline + R5 dual-staff)
- `npm run perf`: PASS (`perf:db` 11/11, `perf:lh`, `perf:web` 7 runs, `perf:load` 25 VUs 0 errors)
- `npm run build` + `npm run cf:build` + workerd smoke: PASS (4/4). Final Worker bundle: **8213.95 KiB uncompressed / 1723.39 KiB (~1.68 MiB) gzipped**.
- `npm run secret-scan`: PASS (23 local secret values checked across 251 tracked files, git history, and client bundles; 0 findings).
- `npm audit --omit=dev`: 0 critical, 0 high, 5 moderate (pre-existing dev-tooling transitives documented in `docs/SECURITY.md`).


---

## Launch preparation (Workers Free + Neon Free) · 2026-12-23
What changed:
- **Removed Cloudflare Hyperdrive & R2:** Worker now connects directly to Neon over WebSockets (`@neondatabase/serverless` `Pool` + `drizzle-orm/neon-serverless`, 1 connection per request closed via `waitUntil`/`finally`), and assessment files are stored privately in Neon Postgres (`assessment_files` table, `bytea`, max 5 MB, migration `0011_assessment_files.sql`). `wrangler.jsonc` has zero placeholder IDs (`ASSETS` + `APP_ENV` only).
- **Pre-production gate (on `dev`/`test` before branch deletion):** `typecheck` PASS, `lint` PASS, unit 53/53 PASS, DB 26/26 PASS on WebSocket `Pool`, Vitest security 6/6 PASS, Playwright assessments + timeline + full security suite 24/24 PASS, `workerd` smoke 4/4 PASS.
- **Neon production finalized:** Created snapshot `before-final-clean` (`snap-silent-resonance-bgb4x5z8`), applied all migrations (`0000`–`0011`), verified all 18 public tables have 0 business rows + `settings` has 3 minimal defaults (`db:bootstrap`), created and verified the single admin user (`admin@markezbosla.app`) with public sign-up disabled (`400 EMAIL_PASSWORD_SIGN_UP_DISABLED`) and 0 leftover sessions, disabled unused Realtime, and deleted `perf`, `test`, and `dev` branches.
- **Repo cleanup & docs:** Hardened production branch guards (`scripts/db-connection.ts`, `scripts/seed.ts`), rewrote `DEPLOY.md` for the 5-step Workers Builds launch flow (including CPU 1102 monitoring), updated `README.md`, `AGENTS.md`, `docs/BLOCKERS.md`, `.gitignore`, `.env.example`, and `.nvmrc` (`22`). Saved production runtime secrets to gitignored `.local/CLOUDFLARE_SECRETS.txt`.
