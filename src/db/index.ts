import "server-only";

import { Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import { cache } from "react";

import { createDemoRequestDb } from "@/demo/runtime-bridge";
import { getBindings } from "@/lib/cloudflare";
import { assertDemoModeSafe, isDemoMode } from "@/lib/demo-mode";
import { getDatabaseUrl } from "@/lib/env";

import * as schema from "./schema";

export * from "./schema";

export type Db = NeonDatabase<typeof schema>;

/** Normalize raw db.execute() results across neon-serverless ({ rows }) and array drivers. */
export function getRows<T = Record<string, unknown>>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  if (result && typeof result === "object" && "rows" in result) {
    const rows = (result as { rows?: unknown }).rows;
    if (Array.isArray(rows)) return rows as T[];
  }
  return [];
}

/**
 * Create a fresh per-request Neon WebSocket Pool + Drizzle instance with an
 * explicit close() callback (used by server actions and route handlers).
 * Uses ONE WebSocket connection (1 subrequest on Cloudflare Workers Free) and
 * supports full interactive transactions + PL/pgSQL functions.
 */
export function createRequestDb(): { db: Db; close: () => Promise<void> } {
  if (isDemoMode()) {
    assertDemoModeSafe(getBindings());
    return createDemoRequestDb();
  }
  const pool = new Pool({
    connectionString: getDatabaseUrl(),
    max: 1,
    idleTimeoutMillis: 1000,
  });
  const db = drizzle(pool, { schema });
  return {
    db,
    close: async () => {
      await pool.end().catch(() => {});
    },
  };
}

/**
 * Per-request memoized Drizzle client for Server Components (via React cache()).
 * Never a module-level global: every request creates its own isolated Pool over
 * a single WebSocket connection.
 */
const getCachedRequestDb = cache(() => createRequestDb().db);

export function getDb(): Db {
  return getCachedRequestDb();
}
