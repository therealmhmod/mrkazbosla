import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

import type { Db } from "@/db";
import * as schema from "@/db/schema";
import { assertDemoModeSafe, getDemoTodayOverride } from "@/lib/demo-mode";

export type DemoPgHolder = {
  client: PGlite;
  db: Db;
  dataDir: string;
  migrated: boolean;
  readyPromise: Promise<void> | null;
};

const GLOBAL_KEY = "__bouslaDemoPgHolder" as const;

function getGlobalSlot(): { [GLOBAL_KEY]?: DemoPgHolder } {
  return globalThis as unknown as { [GLOBAL_KEY]?: DemoPgHolder };
}

export function getDemoDataDir(): string {
  const custom = process.env.DEMO_DATA_DIR?.trim();
  if (custom) return custom === "memory://" ? "memory://" : resolve(custom);
  return resolve(process.cwd(), "data/demo/.runtime/pgdata");
}

export function getDemoMigrationsFolder(): string {
  return resolve(process.cwd(), "src/db/migrations");
}

/**
 * Install a demo-only `demo_now()` helper in PGlite and redirect `now()` calls
 * inside `mark_attended` / `undo_attendance` when DEMO_TODAY is active.
 * Production migrations are NEVER modified; this runs strictly inside PGlite.
 */
export async function configureDemoClockInPglite(client: PGlite): Promise<void> {
  const demoToday = getDemoTodayOverride();

  await client.exec(`
    CREATE OR REPLACE FUNCTION public.demo_now() RETURNS timestamptz
    LANGUAGE plpgsql STABLE AS $$
    DECLARE
      v_exact text := NULLIF(current_setting('bousla.demo_now_override', true), '');
      v_day text := NULLIF(current_setting('bousla.demo_today', true), '');
    BEGIN
      IF v_exact IS NOT NULL THEN
        RETURN v_exact::timestamptz;
      END IF;
      IF v_day IS NULL THEN
        RETURN pg_catalog.now();
      END IF;
      RETURN ((v_day || ' ' || to_char(pg_catalog.now() AT TIME ZONE 'Africa/Cairo', 'HH24:MI:SS'))::timestamp AT TIME ZONE 'Africa/Cairo');
    END;
    $$;
  `);

  // Always wire mark_attended & undo_attendance in PGlite through demo_now()
  // so both historical demo loading and DEMO_TODAY work via the real PL/pgSQL.
  for (const sig of [
    "public.mark_attended(uuid, numeric, numeric, text)",
    "public.undo_attendance(uuid)",
  ]) {
    const res = await client.query<{ def: string }>(
      `SELECT pg_get_functiondef($1::regprocedure) AS def`,
      [sig],
    );
    const def = res.rows[0]?.def;
    if (def && !def.includes("public.demo_now()")) {
      const patched = def.replaceAll("now()", "public.demo_now()");
      await client.exec(patched);
    }
  }

  // Ensure ledger_entries created by mark_attended also use demo_now() so
  // historical demo ledger rows carry their real backdated timestamps.
  await client.exec(`
    ALTER TABLE ledger_entries ALTER COLUMN created_at SET DEFAULT public.demo_now();
  `);

  if (demoToday) {
    await client.exec(`SET bousla.demo_today = '${demoToday}';`);
  } else {
    await client.exec(`RESET bousla.demo_today;`);
  }
}

/**
 * Create a PGlite instance with the exact extensions required by Bousla's
 * real migrations (`pg_trgm`, `btree_gist`).
 */
export function createPgliteClient(dataDir: string): PGlite {
  if (dataDir !== "memory://") {
    mkdirSync(dataDir, { recursive: true });
    return new PGlite(dataDir, { extensions: { pg_trgm, btree_gist } });
  }
  return new PGlite({ extensions: { pg_trgm, btree_gist } });
}

/** Run all real Drizzle migrations against a PGlite client. */
export async function migratePglite(client: PGlite): Promise<void> {
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: getDemoMigrationsFolder() });
  await configureDemoClockInPglite(client);
}

/**
 * Return the shared in-process PGlite + Drizzle instance for demo mode.
 * PGlite allows a single open handle per data directory, so `close()` is a
 * no-op on per-request wrappers; use `closeDemoDb()` on shutdown or reset.
 */
export function getDemoPgHolder(): DemoPgHolder {
  assertDemoModeSafe();
  const slot = getGlobalSlot();
  const dataDir = getDemoDataDir();

  if (slot[GLOBAL_KEY] && slot[GLOBAL_KEY].dataDir === dataDir) {
    return slot[GLOBAL_KEY];
  }

  const client = createPgliteClient(dataDir);
  const db = drizzle(client, { schema }) as unknown as Db;
  const holder: DemoPgHolder = {
    client,
    db,
    dataDir,
    migrated: false,
    readyPromise: null,
  };
  slot[GLOBAL_KEY] = holder;
  return holder;
}

export function createDemoRequestDb(): { db: Db; close: () => Promise<void> } {
  const holder = getDemoPgHolder();
  return {
    db: holder.db,
    close: async () => {
      // Shared embedded PGlite stays open across requests.
    },
  };
}

export async function closeDemoDb(): Promise<void> {
  const slot = getGlobalSlot();
  const existing = slot[GLOBAL_KEY];
  if (existing) {
    slot[GLOBAL_KEY] = undefined;
    await existing.client.close().catch(() => {});
  }
}
