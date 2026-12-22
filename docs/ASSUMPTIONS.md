# Assumptions and decisions

## Prompt overrides (take precedence over AGENTS.md / PLAN.md / PRD.md)
- Auth is **Managed Neon Auth** (managed Better Auth), not self-hosted.
  `requireStaff()` in `src/lib/require-staff.ts` is the single authorization
  entry point. Public sign-up is disabled at Neon level on the `production`,
  `dev`, and `test` branches (verified: `400 EMAIL_PASSWORD_SIGN_UP_DISABLED`).
  Staff are created manually with `neon neon-auth user create`.
- Package manager is **npm** (`package-lock.json` kept). Commands in docs use npm.
- Realtime: evaluated in Stage 7; only lightweight “something changed” signals
  carrying entity type + id are allowed (no PII/money). If skipped, recorded here.
- AI Gateway and Data API are **not** used by the app (provisioned by `neon init`
  earlier, but no app code calls them; `neon.ts` still declares them — see BLOCKERS).
- UI truth is `docs/index-v3/` only. Its money UI shows discount/shares as
  percentages; the PRD (fixed EGP amounts) wins for all money math/UI values.
- `docs/index-v3` tokens: gold primary `#9A7208` (gradient to `#B45309`),
  amber accent `#D97706`, canvas `#F6F5F2` — the shell follows these.
- Never migrate/test on the Neon default (`production`) branch. Local dev uses
  branch `dev`; tests use branch `test` (`TEST_DATABASE_URL` in `.env.test.local`).
  `scripts/db-migrate.ts` refuses production unless `ALLOW_PRODUCTION_MIGRATE=1`.

## PRD assumptions adopted (PRD §9)
- A1: Discount absorbed by the center; specialist fixed share unchanged.
- A2: Insufficient balance at attendance leaves the remainder as client debt.
- A3: Advance deposits never expire; refunds are manual ledger entries.
- A4: Week starts Saturday (Africa/Cairo).
- A5: Follow-up is due the day after attendance by default (setting: `followup_delay_days`).
- A6: Overlapping appointments for the same specialist are blocked.
- A7: All staff have full access; accountability via `audit_log`.
- A8: Email + password auth; public signup disabled; staff created manually.

## Stage 0 decisions
- Driver: `postgres.js` + Drizzle. In the Worker the connection string comes
  from the `HYPERDRIVE` binding; locally tooling/dev fallback is `DATABASE_URL`
  (pooled). The placeholder Hyperdrive id in `wrangler.jsonc` is ignored by
  `getDb()` (localConnectionString contains “placeholder”).
- Calendar: custom RTL week/day grid (no FullCalendar) — smaller Worker bundle,
  exact RTL/time-slot control matching index-v3; re-evaluate only if drag-and-drop
  becomes a requirement. (Recorded here in Stage 2, noted early.)
- Auth on Workers: Managed `@neon/auth` server instance is created per request;
  middleware (`src/middleware.ts`) is an edge cookie-presence check only.
  **Proven in Stage 0**: `opennextjs-cloudflare preview` + real staff login +
  session-validated protected page pass (`scripts/workerd-smoke.mjs`), so no
  self-hosted fallback is needed. `middleware.ts` (deprecated in Next 16 in
  favour of `proxy.ts`) is kept deliberately: `proxy.ts` defaults to the Node
  runtime, which Workers cannot run; access never depends on middleware alone.
- Test staff accounts exist only on the `dev` and `test` Neon branches
  (credentials in gitignored `.env.local` / `.env.test.local`, created via a
  one-off temporary sign-up enablement on those non-production branches, then
  sign-up disabled again on all three branches).

## Stage 7 decision — Realtime
**Skipped for v1.** Neon Realtime stays enabled on the project (no app code
uses it). Rationale: two staff users; every mutation already revalidates the
current view (`router.refresh()`), and navigation re-renders server data, so
staleness windows are tiny. Sealing/subscribing would add Worker bundle,
allowed-origin maintenance per environment, and a beta-API dependency for
marginal benefit. Revisit post-v1 only if simultaneous-edit conflicts appear;
the future signal payload must contain only entity type + id (no PII/money).

## Stage 3 decisions
- Restricted-deposit accounting: ledger entries carry `fund_specialist_id`
  (NULL = general pool, otherwise the pool restricted to that specialist).
  `mark_attended` allocates the charge restricted-pool-first (own specialist),
  then general pool, then remainder as general debt. Funds restricted to
  *other* specialists are never consumed (verified by DB tests).
- Undo semantics: `undo_attendance` reverses only the session-charge entries.
  A pay-now payment taken at the desk stays as received money (refund it
  separately via a refund payment if needed) — cash already received should
  not vanish from the balance.
- Refunds draw from the pool named by the form's restriction field
  (general pool when “any specialist”); pool balances may go negative on
  refunds, which staff see in the balance card breakdown.
- Sessions use a partial unique index (one *active* session per appointment)
  so re-attendance after undo creates a fresh snapshot row while undone rows
  remain for audit.

## Open PRD questions (§10) — defaults used until the owner decides
1. Discount bearer: center only (A1).
2. Restricted deposit remainder when specialist leaves: stays restricted;
   staff must refund/convert manually (no automatic conversion in v1).
3. Group/couple sessions: one appointment per client profile (two profiles = two appointments).
4. Assessment printouts: browser print of the profile/statement views (no letterhead template in v1).
5. Family combined invoices: out of scope.
6. Backups/retention: Neon point-in-time restore; retention policy TBD by owner.
