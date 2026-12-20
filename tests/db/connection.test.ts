import { afterAll, describe, expect, it } from "vitest";

import { closeTestDb, getTestDb } from "./test-db";

afterAll(async () => {
  await closeTestDb();
});

describe("test branch connection", () => {
  it("answers SELECT 1 on the Neon test branch", async () => {
    const { db } = getTestDb();
    const { sql } = await import("drizzle-orm");
    const rows = await db.execute(sql`SELECT 1 AS one, current_database() AS db`);
    expect(rows.length).toBe(1);
    expect(Number((rows[0] as { one: number }).one)).toBe(1);
  });
});
