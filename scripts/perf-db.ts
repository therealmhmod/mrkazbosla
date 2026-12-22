import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";

import { loadEnvFiles } from "./load-env";

loadEnvFiles([".env.perf.local"]);

if (process.env.NEON_BRANCH !== "perf") {
  console.error(`Refusing to run perf:db: NEON_BRANCH is "${process.env.NEON_BRANCH}", expected "perf".`);
  process.exit(1);
}

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL missing in .env.perf.local");
  process.exit(1);
}

type PlanSummary = {
  name: string;
  category: "list_search_detail" | "report" | "write";
  budgetMs: number;
  execMs: number;
  planningMs: number;
  seqScansOnBigTables: string[];
  pass: boolean;
};

const BIG_TABLES = new Set(["appointments", "sessions", "ledger_entries", "payments"]);

function collectSeqScans(plan: Record<string, unknown>, out: string[] = []): string[] {
  const nodeType = String(plan["Node Type"] ?? "");
  const rel = String(plan["Relation Name"] ?? "");
  if (nodeType === "Seq Scan" && BIG_TABLES.has(rel)) {
    out.push(rel);
  }
  const sub = plan["Plans"];
  if (Array.isArray(sub)) {
    for (const child of sub) {
      if (child && typeof child === "object") collectSeqScans(child as Record<string, unknown>, out);
    }
  }
  return out;
}

async function explainQuery(
  sql: postgres.Sql,
  name: string,
  category: PlanSummary["category"],
  budgetMs: number,
  querySql: string,
): Promise<PlanSummary> {
  // Warm up shared buffers once (Neon computes cold-start from storage after idle),
  // then measure warm execution time cleanly.
  await sql.unsafe(`EXPLAIN (ANALYZE, FORMAT JSON) ${querySql}`);
  const rows = await sql.unsafe(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${querySql}`);
  const root = (rows[0] as unknown as { "QUERY PLAN": Array<{ Plan: Record<string, unknown>; "Execution Time": number; "Planning Time": number }> })["QUERY PLAN"][0]!;
  const execMs = Number(root["Execution Time"].toFixed(2));
  const planningMs = Number(root["Planning Time"].toFixed(2));
  const seqScansOnBigTables = [...new Set(collectSeqScans(root.Plan))];
  const pass = execMs <= budgetMs && seqScansOnBigTables.length === 0;
  return { name, category, budgetMs, execMs, planningMs, seqScansOnBigTables, pass };
}

async function main() {
  const sql = postgres(url!, { max: 2, prepare: false });
  try {
    // 1. Measure network RTT via SELECT 1 (10 pings, discard first)
    const rtts: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      const t = performance.now();
      await sql`SELECT 1`;
      const ms = performance.now() - t;
      if (i > 0) rtts.push(ms);
    }
    rtts.sort((a, b) => a - b);
    const medianRtt = Number(rtts[Math.floor(rtts.length / 2)]!.toFixed(1));
    const p95Rtt = Number(rtts[Math.min(rtts.length - 1, Math.floor(rtts.length * 0.95))]!.toFixed(1));

    // Fetch real sample IDs from perf branch
    const [heavyClient] = await sql<{ id: string }[]>`
      SELECT id FROM clients WHERE full_name LIKE 'عميل كثيف 1%' LIMIT 1
    `;
    const [anySpec] = await sql<{ id: string }[]>`SELECT id FROM specialists LIMIT 1`;
    const [scheduledAppt] = await sql<{ id: string }[]>`
      SELECT id FROM appointments WHERE status = 'scheduled' LIMIT 1
    `;
    const heavyId = heavyClient?.id;
    const specId = anySpec?.id;
    if (!heavyId || !specId) {
      throw new Error("Perf dataset not seeded. Run npm run perf:seed first.");
    }

    // Check if full_name_normalized exists yet (baseline vs post-optimization)
    const normCol = await sql<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'clients' AND column_name = 'full_name_normalized'
      ) AS exists
    `;
    const hasNormalized = Boolean(normCol[0]?.exists);

    const results: PlanSummary[] = [];

    // Hot list / search / detail queries (budget <= 10 ms)
    results.push(
      await explainQuery(
        sql,
        "clients_search_arabic_name",
        "list_search_detail",
        10,
        hasNormalized
          ? `SELECT id, full_name, phone, status FROM clients WHERE archived_at IS NULL AND full_name_normalized ILIKE '%احمد%' ORDER BY created_at DESC LIMIT 20`
          : `SELECT id, full_name, phone, status FROM clients WHERE archived_at IS NULL AND full_name ILIKE '%أحمد%' ORDER BY created_at DESC LIMIT 20`,
      ),
    );
    results.push(
      await explainQuery(
        sql,
        "clients_search_phone",
        "list_search_detail",
        10,
        `SELECT id, full_name, phone FROM clients WHERE archived_at IS NULL AND phone ILIKE '%010100012%' LIMIT 20`,
      ),
    );
    results.push(
      await explainQuery(
        sql,
        "calendar_week_appointments",
        "list_search_detail",
        10,
        `SELECT a.id, a.starts_at, a.ends_at, a.status, c.full_name, sp.name, sv.name
         FROM appointments a
         JOIN clients c ON c.id = a.client_id
         JOIN specialists sp ON sp.id = a.specialist_id
         JOIN services sv ON sv.id = a.service_id
         WHERE a.starts_at >= '2025-06-07T00:00:00Z'::timestamptz AND a.starts_at < '2025-06-14T00:00:00Z'::timestamptz
         ORDER BY a.starts_at ASC`,
      ),
    );
    results.push(
      await explainQuery(
        sql,
        "client_ledger_page",
        "list_search_detail",
        10,
        `SELECT id, seq, entry_type, amount, created_at
         FROM ledger_entries
         WHERE client_id = '${heavyId}'::uuid
         ORDER BY seq DESC
         LIMIT 50`,
      ),
    );
    results.push(
      await explainQuery(
        sql,
        "followups_week",
        "list_search_detail",
        10,
        `SELECT f.id, f.status, c.full_name
         FROM followups f
         JOIN clients c ON c.id = f.client_id
         WHERE f.week_start = '2026-12-19'
         LIMIT 50`,
      ),
    );

    // Report / aggregate queries (budget <= 30 ms)
    results.push(
      await explainQuery(
        sql,
        "finance_daily_cash",
        "report",
        30,
        `SELECT p.method, COUNT(*)::int AS cnt, SUM(CASE WHEN p.kind = 'refund' THEN -p.amount ELSE p.amount END) AS net
         FROM payments p
         WHERE p.paid_at >= '2025-06-15T00:00:00Z'::timestamptz AND p.paid_at < '2025-06-16T00:00:00Z'::timestamptz
         GROUP BY p.method`,
      ),
    );
    results.push(
      await explainQuery(
        sql,
        "finance_revenue_month",
        "report",
        30,
        `SELECT s.specialist_id, COUNT(*)::int AS cnt, SUM(s.snapshot_final_price) AS final, SUM(s.snapshot_specialist_share) AS spec, SUM(s.snapshot_center_share) AS center
         FROM sessions s
         WHERE s.undone_at IS NULL AND s.attended_at >= '2025-06-01T00:00:00Z'::timestamptz AND s.attended_at < '2025-07-01T00:00:00Z'::timestamptz
         GROUP BY s.specialist_id`,
      ),
    );
    results.push(
      await explainQuery(
        sql,
        "finance_attendance_month",
        "report",
        30,
        `SELECT a.specialist_id,
           COUNT(*) FILTER (WHERE a.status = 'attended')::int AS attended,
           COUNT(*) FILTER (WHERE a.status = 'no_show')::int AS no_show,
           COUNT(*) FILTER (WHERE a.status = 'cancelled')::int AS cancelled
         FROM appointments a
         WHERE a.starts_at >= '2025-06-01T00:00:00Z'::timestamptz AND a.starts_at < '2025-07-01T00:00:00Z'::timestamptz
           AND a.status IN ('attended', 'no_show', 'cancelled')
         GROUP BY a.specialist_id`,
      ),
    );
    results.push(
      await explainQuery(
        sql,
        "specialist_statement_month",
        "report",
        30,
        `SELECT s.id, s.attended_at, s.snapshot_final_price, s.snapshot_specialist_share, c.full_name, sv.name
         FROM sessions s
         JOIN clients c ON c.id = s.client_id
         JOIN services sv ON sv.id = s.service_id
         WHERE s.specialist_id = '${specId}'::uuid AND s.undone_at IS NULL
           AND s.attended_at >= '2025-06-01T00:00:00Z'::timestamptz AND s.attended_at < '2025-07-01T00:00:00Z'::timestamptz
         ORDER BY s.attended_at ASC`,
      ),
    );
    results.push(
      await explainQuery(
        sql,
        "timeline_heavy_client_aggregates",
        "report",
        30,
        `SELECT COALESCE(e.specialist_id::text, 'general') AS lane_key,
           to_char(e.event_at AT TIME ZONE 'Africa/Cairo', 'YYYY-MM') AS month,
           COUNT(*)::int AS cnt
         FROM client_timeline_events e
         WHERE e.client_id = '${heavyId}'::uuid
         GROUP BY 1, 2
         ORDER BY 2 ASC`,
      ),
    );

    // Measure mark_attended inside a rolled-back transaction so perf DB stays untouched!
    let markAttendedMs = 0;
    if (scheduledAppt?.id) {
      await sql.begin(async (tx) => {
        const rows = await tx.unsafe(
          `EXPLAIN (ANALYZE, FORMAT JSON) SELECT mark_attended('${scheduledAppt.id}'::uuid)`,
        );
        const root = (rows[0] as unknown as { "QUERY PLAN": Array<{ "Execution Time": number }> })["QUERY PLAN"][0]!;
        markAttendedMs = Number(root["Execution Time"].toFixed(2));
        // Roll back so we don't mutate the benchmark dataset
        throw new Error("ROLLBACK_BENCHMARK");
      }).catch((e) => {
        if (!(e instanceof Error && e.message === "ROLLBACK_BENCHMARK")) throw e;
      });
      results.push({
        name: "mark_attended_fn",
        category: "write",
        budgetMs: 50,
        execMs: markAttendedMs,
        planningMs: 0,
        seqScansOnBigTables: [],
        pass: markAttendedMs <= 50,
      });
    }

    // pg_stat_statements top 10 by total_exec_time
    let topStatements: Array<{ query: string; calls: number; mean_ms: number; total_ms: number }> = [];
    try {
      const statRows = await sql<{ query: string; calls: number; mean_ms: number; total_ms: number }[]>`
        SELECT
          LEFT(regexp_replace(query, '\s+', ' ', 'g'), 100) AS query,
          calls::int AS calls,
          ROUND(mean_exec_time::numeric, 2)::float AS mean_ms,
          ROUND(total_exec_time::numeric, 2)::float AS total_ms
        FROM pg_stat_statements
        WHERE query NOT LIKE '%pg_stat_statements%'
        ORDER BY total_exec_time DESC
        LIMIT 10
      `;
      topStatements = statRows;
    } catch {
      // pg_stat_statements may need shared_preload_libraries on some tiers
    }

    mkdirSync(resolve(process.cwd(), "perf-reports"), { recursive: true });
    const report = {
      timestamp: new Date().toISOString(),
      hasNormalized,
      networkRttMs: { median: medianRtt, p95: p95Rtt },
      queries: results,
      topStatements,
    };
    const outPath = resolve(process.cwd(), "perf-reports/db-report.json");
    writeFileSync(outPath, JSON.stringify(report, null, 2));

    console.log(`\n=== DB PERFORMANCE REPORT (Neon perf branch, RTT median=${medianRtt}ms p95=${p95Rtt}ms) ===`);
    console.table(
      results.map((r) => ({
        Query: r.name,
        "Exec (ms)": r.execMs,
        "Budget (ms)": r.budgetMs,
        "Big SeqScans": r.seqScansOnBigTables.join(",") || "none",
        Status: r.pass ? "PASS" : "FAIL",
      })),
    );

    const failed = results.filter((r) => !r.pass);
    if (failed.length > 0 && process.env.PERF_DB_ALLOW_BASELINE_FAIL !== "1") {
      console.error(`FAIL: ${failed.length} queries exceeded budget or had big-table seq scans.`);
      process.exit(1);
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
