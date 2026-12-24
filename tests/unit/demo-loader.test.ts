import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";

import { closeDemoDb, getDemoPgHolder } from "@/demo/db";
import {
  ensureDemoDbReady,
  loadDemoDatasetIntoPglite,
  reconcileDemoDb,
  stableDemoUuid,
} from "@/demo/loader";
import {
  resolveRelativeCairoDate,
  resolveRelativeCairoInstant,
  resolveRelativeWeekStart,
} from "@/demo/schema";
import { DEMO_SEED, generateDemoDataset } from "@/demo/seed-generator";
import { cairoDateString, todayCairo } from "@/lib/dates";

const envRecord = process.env as Record<string, string | undefined>;
const SAVED: Record<string, string | undefined> = {};
const KEYS = ["DEMO_MODE", "DEMO_TODAY", "DEMO_DATA_DIR", "APP_ENV"] as const;

beforeEach(() => {
  for (const k of KEYS) {
    SAVED[k] = envRecord[k];
    delete envRecord[k];
  }
});

afterEach(async () => {
  await closeDemoDb();
  for (const k of KEYS) {
    if (SAVED[k] === undefined) delete envRecord[k];
    else envRecord[k] = SAVED[k];
  }
});

describe("demo seed determinism & relative dates", () => {
  it("produces identical JSON for the same seed", () => {
    const a = generateDemoDataset(DEMO_SEED);
    const b = generateDemoDataset(DEMO_SEED);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.specialists).toHaveLength(6);
    expect(a.services).toHaveLength(10);
    expect(a.clients).toHaveLength(40);
  });

  it("computes relative Cairo dates and Saturday week starts accurately", () => {
    // 2026-10-15 is a Thursday -> Saturday week start is 2026-10-10
    expect(resolveRelativeWeekStart("2026-10-15", 0)).toBe("2026-10-10");
    expect(resolveRelativeWeekStart("2026-10-15", -1)).toBe("2026-10-03");
    // Saturday itself starts that same Saturday
    expect(resolveRelativeWeekStart("2026-10-10", 0)).toBe("2026-10-10");
    expect(resolveRelativeCairoDate("2026-10-15", -12)).toBe("2026-10-03");

    const instant = resolveRelativeCairoInstant("2026-10-15", 0, "17:00");
    expect(cairoDateString(instant)).toBe("2026-10-15");
  });

  it("respects DEMO_TODAY in todayCairo()", () => {
    envRecord.DEMO_MODE = "1";
    envRecord.DEMO_TODAY = "2026-10-15";
    expect(todayCairo()).toBe("2026-10-15");
  });
});

describe("demo loader, star client balances, and idempotency", () => {
  it("loads the dataset, reconciles all balances, and is idempotent", async () => {
    envRecord.DEMO_MODE = "1";
    envRecord.DEMO_TODAY = "2026-10-15";
    envRecord.DEMO_DATA_DIR = "memory://";

    const holder = getDemoPgHolder();
    const dataset = generateDemoDataset(DEMO_SEED);
    const report = await loadDemoDatasetIntoPglite(holder.client, holder.db, dataset, {
      anchorToday: "2026-10-15",
    });

    expect(report.ok).toBe(true);
    expect(report.clientsChecked).toBe(40);
    expect(report.specialistsChecked).toBe(6);
    expect(report.assessmentsChecked).toBe(2);
    expect(report.sessionsChecked).toBeGreaterThanOrEqual(140);

    // Star Client B: 2200 deposit - 3 * (220 - 20) = 1600.00
    const starBId = stableDemoUuid("client", "cl-star-b");
    const balB = await holder.db.execute(
      sql`SELECT balance::text FROM client_balances WHERE client_id = ${starBId}::uuid`,
    );
    expect((balB as unknown as { rows: Array<{ balance: string }> }).rows[0]?.balance).toBe("1600.00");

    // Star Client C: owes 450.00 (-450.00)
    const starCId = stableDemoUuid("client", "cl-star-c");
    const balC = await holder.db.execute(
      sql`SELECT balance::text FROM client_balances WHERE client_id = ${starCId}::uuid`,
    );
    expect((balC as unknown as { rows: Array<{ balance: string }> }).rows[0]?.balance).toBe("-450.00");

    // Star Client D: restricted deposit 1200 for sp-5, 1 x 350 attended -> 850.00 restricted
    const starDId = stableDemoUuid("client", "cl-star-d");
    const sp5Id = stableDemoUuid("specialist", "sp-5");
    const fundD = await holder.db.execute(
      sql`SELECT fund_balance::text FROM client_fund_balances WHERE client_id = ${starDId}::uuid AND fund_specialist_id = ${sp5Id}::uuid`,
    );
    expect((fundD as unknown as { rows: Array<{ fund_balance: string }> }).rows[0]?.fund_balance).toBe("850.00");

    // Star Client A: >= 22 attended sessions
    const starAId = stableDemoUuid("client", "cl-star-a");
    const sessA = await holder.db.execute(
      sql`SELECT COUNT(*)::int AS cnt FROM sessions WHERE client_id = ${starAId}::uuid AND undone_at IS NULL`,
    );
    expect(Number((sessA as unknown as { rows: Array<{ cnt: number }> }).rows[0]?.cnt)).toBeGreaterThanOrEqual(22);

    // Star Client H (heavy): >= 1,000 events in client_timeline_events
    const heavyId = stableDemoUuid("client", "cl-star-heavy");
    const heavyEvents = await holder.db.execute(
      sql`SELECT COUNT(*)::int AS cnt FROM client_timeline_events WHERE client_id = ${heavyId}::uuid`,
    );
    expect(
      Number((heavyEvents as unknown as { rows: Array<{ cnt: number }> }).rows[0]?.cnt),
    ).toBeGreaterThanOrEqual(1000);

    // Star Client Z (empty): 1 event (registration only), 0 sessions
    const emptyId = stableDemoUuid("client", "cl-star-empty");
    const emptySess = await holder.db.execute(
      sql`SELECT COUNT(*)::int AS cnt FROM sessions WHERE client_id = ${emptyId}::uuid`,
    );
    expect(Number((emptySess as unknown as { rows: Array<{ cnt: number }> }).rows[0]?.cnt)).toBe(0);

    // Idempotency: ensureDemoDbReady does not duplicate rows
    holder.migrated = false;
    await ensureDemoDbReady();
    const afterReconcile = await reconcileDemoDb(holder.db);
    expect(afterReconcile.clientsChecked).toBe(40);
    expect(afterReconcile.sessionsChecked).toBe(report.sessionsChecked);
  }, 20_000);
});
