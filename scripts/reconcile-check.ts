import postgres from "postgres";
import { loadEnvFiles } from "./load-env";

loadEnvFiles([process.env.BOUSLA_ENV_FILE ?? ".env.local"]);

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL missing");
  process.exit(1);
}

async function main() {
  const sql = postgres(url!, { max: 1, prepare: false });
  try {
    // 1. Every client balance view row equals SUM(ledger_entries.amount)
    const drift = await sql<{ client_id: string; view_bal: string; sum_bal: string }[]>`
      WITH ledger_sums AS (
        SELECT client_id, COALESCE(SUM(amount), 0)::numeric(12,2) AS sum_bal
        FROM ledger_entries
        GROUP BY client_id
      )
      SELECT
        COALESCE(cb.client_id, ls.client_id) AS client_id,
        COALESCE(cb.balance, 0)::text AS view_bal,
        COALESCE(ls.sum_bal, 0)::text AS sum_bal
      FROM client_balances cb
      FULL OUTER JOIN ledger_sums ls ON ls.client_id = cb.client_id
      WHERE COALESCE(cb.balance, 0) <> COALESCE(ls.sum_bal, 0)
    `;

    // 2. Every active session satisfies snapshot_center_share + snapshot_specialist_share = snapshot_final_price
    const badSessions = await sql<{ id: string }[]>`
      SELECT id FROM sessions
      WHERE undone_at IS NULL
        AND (snapshot_center_share + snapshot_specialist_share) <> snapshot_final_price
    `;

    // 3. No duplicate active sessions per appointment
    const dupSessions = await sql<{ appointment_id: string; cnt: number }[]>`
      SELECT appointment_id, COUNT(*)::int AS cnt
      FROM sessions
      WHERE undone_at IS NULL
      GROUP BY appointment_id
      HAVING COUNT(*) > 1
    `;

    const [counts] = await sql<{ clients: number; sessions: number; ledger: number; payments: number }[]>`
      SELECT
        (SELECT COUNT(*)::int FROM clients) AS clients,
        (SELECT COUNT(*)::int FROM sessions WHERE undone_at IS NULL) AS sessions,
        (SELECT COUNT(*)::int FROM ledger_entries) AS ledger,
        (SELECT COUNT(*)::int FROM payments) AS payments
    `;

    console.log("Reconciliation counts:", JSON.stringify(counts));
    console.log("Balance drift rows:", drift.length);
    console.log("Session share mismatch rows:", badSessions.length);
    console.log("Duplicate active session rows:", dupSessions.length);

    if (drift.length || badSessions.length || dupSessions.length) {
      console.error("RECONCILIATION FAILED");
      process.exit(1);
    }
    console.log("RECONCILIATION PASS");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
