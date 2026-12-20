import { existsSync } from "node:fs";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import * as schema from "@/db/schema";

import { loadTestEnv } from "./test-db";

/** Apply all migrations to the Neon `test` branch once per DB-test run. */
export default async function globalSetup() {
  const url = loadTestEnv();
  const client = postgres(url, { max: 1, prepare: false });
  try {
    // Before Stage 1 there are no migrations yet; the migrator needs a journal.
    if (!existsSync("src/db/migrations/meta/_journal.json")) return;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    await migrate(drizzle(client, { schema }), { migrationsFolder: "src/db/migrations" });
  } finally {
    await client.end();
  }
}
