import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type postgres from "postgres";

import * as schema from "../src/db/schema";

import { loadEnvFiles } from "./load-env";

export type ScriptDb = PostgresJsDatabase<typeof schema>;

export function createDb(client: ReturnType<typeof postgres>): ScriptDb {
  return drizzle(client, { schema });
}

/**
 * Hard guard for scripts that must NEVER run against production (seeds, resets, tests).
 */
export function assertNeverProduction(actionName: string): void {
  const branch = (process.env.NEON_BRANCH ?? "").toLowerCase();
  if (branch === "production" || branch === "main") {
    throw new Error(
      `Refusing to run ${actionName} against the Neon production (${branch}) branch. ` +
        "Create a dev/test branch first (`neon branches create --name dev`) and pull its env.",
    );
  }
}

/**
 * Direct (unpooled) connection string for local scripts, from .env.local.
 * Refuses to target the Neon default (production) branch unless explicitly
 * overridden — migrations/tests must never run there by accident.
 */
export function getDbConnectionStringForScripts(): string {
  // BOUSLA_ENV_FILE lets seed/migrate target e.g. .env.test.local (test branch).
  loadEnvFiles([process.env.BOUSLA_ENV_FILE ?? ".env.local", ".env.local", ".env"]);
  const branch = (process.env.NEON_BRANCH ?? "").toLowerCase();
  if ((branch === "production" || branch === "main") && process.env.ALLOW_PRODUCTION_MIGRATE !== "1") {
    throw new Error(
      "Refusing to migrate the Neon production (default) branch. " +
        "Create a dev branch (`neon branches create --name dev`) and pull its env first, " +
        "or set ALLOW_PRODUCTION_MIGRATE=1 explicitly.",
    );
  }
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL_UNPOOLED (or DATABASE_URL) is not set. Run `neon env pull` first.");
  }
  return url;
}
