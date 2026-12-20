import "server-only";

import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { getHyperdriveConnectionString } from "@/lib/cloudflare";
import { getDatabaseUrl } from "@/lib/env";

import * as schema from "./schema";

export * from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;

/**
 * A fresh Drizzle client for the current request — never a module-level
 * global (Workers isolates must not capture env/bindings).
 * In the Worker this goes through the HYPERDRIVE binding; locally and in
 * tooling it uses DATABASE_URL (pooled). Placeholder local Hyperdrive
 * strings from wrangler.jsonc are ignored in favour of DATABASE_URL.
 */
export function getDb(): Db {
  const connectionString = getHyperdriveConnectionString() ?? getDatabaseUrl();
  const client = postgres(connectionString, {
    max: 1,
    idle_timeout: 5,
    // PgBouncer (Neon pooling) runs in transaction mode: prepared
    // statements would break across pooled backends.
    prepare: false,
  });
  return drizzle(client, { schema });
}
