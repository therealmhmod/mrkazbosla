// Apply Drizzle migrations to DATABASE_URL_UNPOOLED (dev) — never to the
// Neon default/production branch from this script's default env file.
// For the test branch DB tests migrate themselves via TEST_DATABASE_URL.
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import { getDbConnectionStringForScripts } from "./db-connection";
import { createDb } from "./db-connection";

async function main() {
  const url = getDbConnectionStringForScripts();
  // "postgresql://...@...neon.tech/neondb?sslmode=require" — postgres.js is fine with it.
  const client = postgres(url, { max: 1, prepare: false });
  try {
    const db = createDb(client);
    await migrate(db, { migrationsFolder: "src/db/migrations" });
    console.log("db:migrate ok");
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error("db:migrate failed:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
