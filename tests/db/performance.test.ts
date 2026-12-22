import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { getRows } from "@/db";

import { closeTestDb, getTestDb } from "./test-db";

afterAll(async () => {
  await closeTestDb();
});

/**
 * Index-usage checks: with seqscan disabled, the planner must pick the
 * intended indexes for the hot query shapes (search, calendar range,
 * ledger-by-client, followups-by-week). Small tables would otherwise
 * reasonably seq-scan, so we force the choice to prove the index exists
 * and is usable for the predicate.
 */
describe("index usage for hot queries", () => {
  it("plans use the intended indexes (checked via EXPLAIN in one transaction)", async () => {
    const { db } = getTestDb();
    const clientRes = await db.execute(sql`SELECT id FROM clients LIMIT 1`);
    const clientId = String(getRows<{ id: unknown }>(clientRes)[0]!.id);

    const text = (rows: unknown) =>
      getRows<{ "QUERY PLAN": string }>(rows).map((r) => r["QUERY PLAN"]).join("\n");

    const [namePlan, apptPlan, ledgerPlan, followPlan] = await db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL enable_seqscan = off`);
      const name = await tx.execute(
        sql`EXPLAIN SELECT id FROM clients WHERE full_name ILIKE '%اختبار%'`,
      );
      const appt = await tx.execute(
        sql`EXPLAIN SELECT id FROM appointments WHERE specialist_id = ${clientId} AND starts_at >= now()`,
      );
      const ledger = await tx.execute(
        sql`EXPLAIN SELECT seq FROM ledger_entries WHERE client_id = ${clientId} ORDER BY seq DESC LIMIT 10`,
      );
      const follow = await tx.execute(
        sql`EXPLAIN SELECT id FROM followups WHERE week_start = DATE '2026-12-19'`,
      );
      return [text(name), text(appt), text(ledger), text(follow)] as const;
    });

    expect(namePlan).toContain("clients_full_name_trgm_idx");
    expect(apptPlan).toContain("appointments_specialist_start_idx");
    expect(ledgerPlan).toContain("ledger_client_seq_idx");
    expect(followPlan).toContain("followups_week_start_idx");
  });
});
