import { Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import * as schema from "@/db/schema";

export type TestDb = NeonDatabase<typeof schema>;

let cached: { db: TestDb; pool: Pool } | undefined;

/** Load TEST_DATABASE_URL from .env.test.local (never .env.local). */
export function loadTestEnv(): string {
  try {
    const content = readFileSync(resolve(process.cwd(), ".env.test.local"), "utf8");
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^([^#=\s]+)=(.*)$/);
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2].trim().replace(/^"|"$/g, "");
      }
    }
  } catch {
    // Fall through to the real environment (CI secrets).
  }
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL is not set. Create a test branch with `neon branches create --name test` and pull its env to `.env.test.local`.",
    );
  }
  if (!url.includes("neon.tech")) {
    throw new Error("TEST_DATABASE_URL must point at Neon (test branch), never at production tooling defaults.");
  }
  if (process.env.NEON_BRANCH === "production" || process.env.NEON_BRANCH === "main") {
    throw new Error("Refusing to run DB tests against the production Neon branch.");
  }
  return url;
}

export function getTestDb(): { db: TestDb; pool: Pool } {
  if (!cached) {
    const pool = new Pool({ connectionString: loadTestEnv(), max: 4 });
    cached = { pool, db: drizzle(pool, { schema }) };
  }
  return cached;
}

export async function closeTestDb(): Promise<void> {
  if (cached) {
    await cached.pool.end();
    cached = undefined;
  }
}
