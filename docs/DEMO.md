# Bousla Center (مركز بوصلة) — Local Demo Mode

Demo mode runs the **full Bousla Center platform** locally on your computer with **100% fake data**, **no Neon**, **no Cloudflare**, **no `.env` file**, and **no internet connection** — designed for recording product walkthrough videos and live training.

---

## Quick Start

```bash
npm run demo
```

- Opens on **`http://localhost:3100`** (isolated from `npm run dev` on `:3000` and built into `.next-demo/` so `.next/` is never overwritten).
- Demo login credentials (also shown on the login screen):
  - **Email:** `demo@bousla.demo`
  - **Password:** `demo1234`
- First run automatically builds `.next-demo/` and initializes the embedded Postgres database (`data/demo/.runtime/pgdata`) from `data/demo/*.json`.

### All Demo Scripts

| Command | What it does |
|---|---|
| `npm run demo` | Build `.next-demo` if missing, initialize PGlite DB if missing, start on `:3100` |
| `npm run demo:build` | Force rebuild `.next-demo` with `DEMO_MODE=1` |
| `npm run demo:dev` | Run Next.js dev server in demo mode on `:3100` |
| `npm run demo:reset` | Wipe `data/demo/.runtime/` and rebuild the PGlite database from `data/demo/*.json` (runs full financial reconciliation) |
| `npm run demo:seed` | Deterministically regenerate `data/demo/*.json` and `data/demo/files/*.pdf` (fixed seed `20261224`) |
| `npm run test:demo` | Run Playwright E2E demo QA & live-flow tests against `:3100` |
| `npm run demo:record` | Record a slow, 1920×1080 `.webm` walkthrough + clean screenshots into `demo-output/` |

---

## Recording Controls

### 1. Hide the Demo Banner for a Clean Recording
By default, demo mode displays a dismissible amber banner (`نسخة تجريبية — بيانات وهمية`) with a quick reset button. You can either click the **×** button on the banner, or hide it completely via env:

**PowerShell:**
```powershell
$env:DEMO_BANNER = "0"; npm run demo
```

**Bash:**
```bash
DEMO_BANNER=0 npm run demo
```

### 2. Freeze "Today's Date" (`DEMO_TODAY`)
All dates in `data/demo/*.json` are stored **relative to today** (`daysFromToday`), so the demo always looks current. To freeze the date for reproducible video takes (dashboard "today", week boundaries, attendance timestamps):

**PowerShell:**
```powershell
$env:DEMO_TODAY = "2026-10-15"; npm run demo:reset; npm run demo
```

### 3. Show Loading States on Camera (`DEMO_LATENCY_MS`)
Because embedded PGlite is local and sub-millisecond, you can add optional demo-only latency to demonstrate the progress bar, skeletons, pending buttons, and optimistic updates on camera:

**PowerShell:**
```powershell
$env:DEMO_LATENCY_MS = "600"; npm run demo
```

`DEMO_LATENCY_MS` defaults to `0` and is **hard-disabled outside demo mode** (ignored in production and Cloudflare Workers). The Neon cold-start notice is automatically suppressed in demo mode.

### 4. Reset Between Takes
- **In-app:** Click **إعادة ضبط البيانات التجريبية** in the top demo banner or in the user menu (top-left avatar dropdown).
- **CLI:** Stop the server and run `npm run demo:reset`.

---

## Editing the Demo Story (JSON Source of Truth)

The source of truth for the demo is the human-editable JSON folder `data/demo/`:

- `data/demo/specialists.json` — 7 specialists (6 active + 1 archived with history: `د. هاني عبد المجيد`), their fixed per-service shares, and weekly working hours
- `data/demo/services.json` — 12 services (10 active + 1 archived + 1 in trash)
- `data/demo/clients.json` — 46 fake clients (including Star Clients A–G, Heavy Timeline client, Empty Timeline client, 3 archived clients including 1 with a balance, 2 trashed clients — one without history and one with history — and 1 anonymized client)
- `data/demo/appointments.json` — ~180 appointments (4 months history, 7 today, recurring weekly series, 2 weeks ahead)
- `data/demo/payments.json` — deposits, session payments, restricted deposits, 1 voided payment (`pay-void-1` on Star Client B), and today's cash/Vodafone Cash/InstaPay split
- `data/demo/followups.json` — current week's follow-ups (`pending`, `done`, `no_answer`, `postponed`)
- `data/demo/assessments.json` + `data/demo/files/` — IQ & ADHD assessment reports with placeholder PDF attachments
- `data/demo/payouts.json` — partial payouts for each specialist plus 1 voided payout (`po-void-1` on `د. طارق المنشاوي`)
- `data/demo/audit.json` — recent audit log entries
- `data/demo/settings.json` — center name, fake center phone, follow-up delay, WhatsApp template

After editing any JSON file, run `npm run demo:reset` to rebuild the embedded database and run the automatic reconciliation check.

---

## What Is Fake

- **Names:** 100% invented Egyptian-style Arabic names — no real people.
- **Phones:** Reserved fake range `01000000000`–`01000000999`.
- **Emails:** Placeholder `@bousla.demo` addresses (`demo@bousla.demo`, `dr.tariq@bousla.demo`, etc.).
- **Files:** Generated placeholder PDFs in `data/demo/files/` clearly labeled as demo files.

---

## How Demo Mode Differs from Production

| Area | Production (Cloudflare Workers + Neon) | Local Demo Mode (`DEMO_MODE=1`) |
|---|---|---|
| **Database** | Neon Postgres over WebSockets (`@neondatabase/serverless`) | Embedded Postgres WASM (`@electric-sql/pglite`) persisted to `data/demo/.runtime/pgdata` |
| **SQL & Money Engine** | Real migrations, triggers, views, `mark_attended`, `undo_attendance` | **Identical** — runs the exact same real migrations, triggers, views, and PL/pgSQL functions |
| **Authentication** | Managed Neon Auth (Better Auth) | Local signed-cookie adapter (`demo@bousla.demo` / `demo1234`); public sign-up still blocked |
| **WhatsApp & `tel:` Links** | Opens WhatsApp / dialer | Opens an in-app preview dialog showing the prefilled Arabic message so recordings never leave the app |
| **Fonts & Network** | Self-hosted local `IBM Plex Sans Arabic` `.woff2` | Same — **zero** external network requests |
| **Production Safety** | `@/demo/runtime-bridge` is aliased to a 10-line throwing stub at build time; zero PGlite or demo code is bundled in the Worker | Refuses to start if Cloudflare Workers runtime, `APP_ENV=production`, or any `DATABASE_URL`/`NEON_AUTH_BASE_URL` is detected |
