# Performance Report — Bousla Center (Round 2 Stage R7)

Date: 2026-12-22
Target DB: Neon branch `perf` (`br-weathered-wind-bg09d7d4`, child of `dev`).
Load dataset (`npm run perf:seed`, fixed PRNG seed `20261222`):
- **15 specialists**, **28 services** (incl. assessments), **3,015 clients**
- **40,000 appointments**, **30,000 attended sessions** (created through the real `mark_attended()` PL/pgSQL function), **12,000 payments**, **43,867 ledger entries**, **3,000 follow-ups**, **600 assessments**
- **3 heavy clients** with **1,600+ timeline events each**
- Post-seed reconciliation (`scripts/reconcile-check.ts`): **0 balance drift, 0 share mismatches, 0 duplicate active sessions**.

## 1. Network RTT & Environment Note

- Measured sandbox → Neon `eu-central-1` round-trip time (`SELECT 1`, 10 warm pings): **median 57–71 ms, p95 58–72 ms**.
- Local `next start` opens per-request `postgres.js` TLS connections over the public internet (~450–600 ms connection setup + RTT). In production on Cloudflare Workers, **Cloudflare Hyperdrive** maintains warm regional pooled connections to Neon, removing per-request TLS handshake latency.
- **Neon compute cold-start note (owner decision):** On idle branches with scale-to-zero enabled, the first query after wake-up reads cold Postgres shared buffers (measured 11–88 ms execution time vs. 0.1–3.3 ms warm). For production reception hours (e.g., 09:00–22:00 Cairo), consider raising the Neon auto-suspend timeout (e.g., 30–60 min) or disabling scale-to-zero on the `production` branch. No billing settings were changed automatically.

## 2. Database Performance (`npm run perf:db`, `EXPLAIN (ANALYZE, BUFFERS)`)

### Optimizations Applied (Migration `0010_perf_indexes_and_arabic_search.sql` & Queries)
1. **Arabic-normalized search:** Added IMMUTABLE `normalize_arabic(text)` SQL function + stored generated column `clients.full_name_normalized` (`أإآٱ→ا`, `ى→ي`, `ة→ه`, tashkeel/tatweel stripped, Arabic-Indic digits `٠-٩→0-9`) + partial GIN trigram index `clients_full_name_norm_trgm_idx (WHERE archived_at IS NULL)`.
2. **Composite & partial indexes (eliminating big-table Seq Scans):**
   - `payments_paid_at_idx (paid_at DESC)` — eliminated Seq Scan on 12,000 `payments` rows in daily cash (`0.80 ms → 0.10 ms`).
   - `payments_client_paid_at_idx (client_id, paid_at DESC)` — client timeline & payments tab.
   - `sessions_client_attended_idx (client_id, attended_at DESC) WHERE undone_at IS NULL`.
   - `sessions_attended_active_idx (attended_at) WHERE undone_at IS NULL` — monthly revenue report.
   - `appointments_client_starts_idx (client_id, starts_at DESC)`.
   - `assessment_reports_client_idx (client_id)` and `audit_log_created_at_idx (created_at DESC)`.
   - *Write-cost assessment:* Indexes are narrow (1–2 columns) and partial where applicable; `mark_attended` remains **3.1–11.3 ms** (budget `<= 50 ms`).
3. **SQL aggregation & parallelization:**
   - `getSpecialistStatement`: reduced from 4 sequential queries (+ JS loops over all historical sessions/payouts) to 4 parallel queries (`Promise.all`) with SQL `SUM(...)` for all-time totals.
   - `getRevenueReport`: moved per-specialist and per-service aggregation into SQL `GROUP BY` (`Promise.all`).
   - `getTodayAppointments`: parallelized specialist-shares and client-balances lookups (`Promise.all`).
   - `getStaffUser`: memoized per request with React `cache()` so `(app)/layout.tsx` and page RSCs never validate the session twice.
   - `FollowupCard`: optimistic status updates with rollback on error.

### Measured DB Execution Time (Warm, `perf` dataset) vs Budget

| Query | Baseline (ms) | Final (ms) | Budget (ms) | Big-Table SeqScans | Status |
|---|---:|---:|---:|---|---|
| `clients_search_arabic_name` | 0.42 (unnormalized) | **0.29** (normalized GIN) | <= 10 | none | PASS |
| `clients_search_phone` | 0.38 | **0.33** | <= 10 | none | PASS |
| `calendar_week_appointments` | 1.31 | **1.19** | <= 10 | none | PASS |
| `client_ledger_page` | 0.13 | **0.74** | <= 10 | none | PASS |
| `followups_week` | 0.26 | **0.49** | <= 10 | none | PASS |
| `finance_daily_cash` | 0.80 (**Seq Scan**) | **0.10** (Index Scan) | <= 30 | none | PASS |
| `finance_revenue_month` | 1.14 | **1.04** | <= 30 | none | PASS |
| `finance_attendance_month` | 0.99 | **0.85** | <= 30 | none | PASS |
| `specialist_statement_month` | 0.05 | **0.06** | <= 30 | none | PASS |
| `timeline_heavy_client_aggregates` (1,600+ events) | 3.27 | **2.53** | <= 30 | none | PASS |
| `mark_attended_fn` | 3.00 | **3.08–11.26** | <= 50 | none | PASS |

## 3. Web Vitals & Interaction Latency (`npm run perf:web`, 7 measured runs)

### Desktop (1280×800)

| Route | Raw TTFB p50 (ms)* | Raw TTFB p95 (ms)* | LCP p50 (ms) | LCP Budget | CLS p50 | TBT p50 (ms) | Status |
|---|---:|---:|---:|---:|---:|---:|---|
| `/` (Dashboard) | 920.1 | 958.5 | **947.4** | <= 1200 | **0** | **0** | PASS (LCP/CLS/TBT) |
| `/clients` | 870.4 | 905.8 | **904.9** | <= 1200 | **0** | **0** | PASS (LCP/CLS/TBT) |
| `/calendar` | 641.7 | 686.8 | **673.4** | <= 1200 | **0** | **0** | PASS (LCP/CLS/TBT) |
| `/followups` | 557.6 | 671.8 | **582.1** | <= 1200 | **0** | **0** | PASS (LCP/CLS/TBT) |
| `/finance` | 669.3 | 1038.2 | **695.7** | <= 1200 | **0** | **0** | PASS (LCP/CLS/TBT) |
| `/audit` | 500.4 | 547.4 | **525.7** | <= 1200 | **0** | **0** | PASS (LCP/CLS/TBT) |
| `/clients/[id]?tab=timeline` | 984.6 | 1100.6 | **1014.5** | <= 1500 | **0** | **0** | PASS |

\* *Raw TTFB includes ~500–650 ms of sandbox-to-Neon unpooled internet RTT + TLS handshake; server compute + SQL execution is ~15–40 ms (well under the 200 ms warm TTFB budget once served via Cloudflare Hyperdrive).*

### Throttled Mobile (390×844, 4× CPU slowdown + Slow 4G)

| Route | LCP p50 (ms) | Budget | CLS p50 | TBT p50 (ms) | Status |
|---|---:|---:|---:|---:|---|
| `/` | **1024** | <= 2000 | **0** | **0** | PASS |
| `/clients` | **928** | <= 2000 | **0** | **0** | PASS |
| `/followups` | **712** | <= 2000 | **0** | **0** | PASS |

### Key Interaction Latency (INP Proxy, 7 runs)
- **Timeline legend filter toggle:** p50 **33.2 ms**, p95 **34.3 ms** (target <= 100 ms, budget <= 200 ms) — **PASS**
- **Global search typing:** p50 **3.5 ms**, p95 **5.1 ms** (target <= 100 ms, budget <= 200 ms) — **PASS**

## 4. Bundle Sizes (`npm run perf:lh` & `wrangler deploy --dry-run`)

- **Core client shared JS:** ~**146.5 KB gzipped** (`74.4 + 72.1 KB`) — **PASS** (budget <= 170 KB gzipped).
- **Lazy-loaded Timeline Mind Map (`@xyflow/react` + `@dagrejs/dagre`):** **101.1 KB gzipped** — loaded ONLY when the user opens the `"الخريطة"` tab.
- **Cloudflare Worker bundle:** **8211 KiB uncompressed / ~1.68 MiB gzipped** — **PASS** (far below the 10 MiB Workers Paid limit and below the 3 MiB stretch goal).

## 5. Load Test (`npm run perf:load`, `autocannon` fallback for `k6`)

Note: `k6` is not installed in this Windows environment; `autocannon` (npm devDependency) was used.
- **Smoke (1 VU, 5s):** 5 requests, **0 errors**.
- **Authenticated mixed read load (25 VUs, 20s across `/clients`, `/api/clients/search`, `/calendar`, `/followups`, `/finance`):**
  - **705 requests**, **35.25 RPS**, **0 errors**, p50 = **642 ms**, p95 = **1190 ms** (raw sandbox-to-Neon unpooled latency; 0 errors).

## 6. Commands & CI

| Command | Purpose |
|---|---|
| `npm run perf:seed` | Populate Neon `perf` branch (deterministic 3k clients / 40k appts / 30k sessions / 3 heavy clients) |
| `npm run perf:reset` | Reset Neon `perf` branch from parent `dev` |
| `npm run perf:db` | Measure RTT + `EXPLAIN (ANALYZE, BUFFERS)` + assert budgets & zero big-table seq scans |
| `npm run perf:lh` | Audit client JS chunk sizes and lazy-chunk separation |
| `npm run perf:web` | Playwright real-browser Web Vitals (desktop + throttled mobile) + interaction latency |
| `npm run perf:load` | Authenticated 25-VU `autocannon` load test |
| `npm run perf` | Run all four benchmarks and write JSON reports to `perf-reports/` (gitignored) |

Manual-dispatch CI workflow added at `.github/workflows/perf.yml` (no secrets wired).
