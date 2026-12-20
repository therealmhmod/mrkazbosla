import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "@/db/schema";

export type TestDb = PostgresJsDatabase<typeof schema>;

let cached: { db: TestDb; client: ReturnType<typeof postgres> } | undefined;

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
      "TEST_DATABASE_URL is not set. Pull the test branch env: `neon env pull --branch test --file .env.test.local` and set TEST_DATABASE_URL to its DATABASE_URL_UNPOOLED.",
    );
  }
  if (!url.includes("neon.tech")) {
    throw new Error("TEST_DATABASE_URL must point at Neon (test branch), never at production tooling defaults.");
  }
  return url;
}

export function getTestDb(): { db: TestDb; client: ReturnType<typeof postgres> } {
  if (!cached) {
    const client = postgres(loadTestEnv(), { max: 4, prepare: false });
    cached = { client, db: drizzle(client, { schema }) };
  }
  return cached;
}

export async function closeTestDb(): Promise<void> {
  if (cached) {
    await cached.client.end();
    cached = undefined;
  }
}
