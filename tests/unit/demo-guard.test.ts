import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";

import { closeDemoDb, createDemoRequestDb, getDemoPgHolder, migratePglite } from "@/demo/db";
import { assertDemoModeSafe, getDemoTodayOverride, isDemoBannerEnabled, isDemoMode } from "@/lib/demo-mode";
import { appointments, clients, services, specialistServices, specialists } from "@/db/schema";

const SAVED_ENV: Record<string, string | undefined> = {};
const ENV_KEYS = [
  "DEMO_MODE",
  "DEMO_BANNER",
  "DEMO_TODAY",
  "DEMO_DATA_DIR",
  "APP_ENV",
  "CF_PAGES",
  "CLOUDFLARE",
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "TEST_DATABASE_URL",
  "NEON_AUTH_BASE_URL",
  "NEON_REALTIME_URL",
] as const;

const envRecord = process.env as Record<string, string | undefined>;

beforeEach(() => {
  for (const k of ENV_KEYS) {
    SAVED_ENV[k] = envRecord[k];
    delete envRecord[k];
  }
});

afterEach(async () => {
  await closeDemoDb();
  for (const k of ENV_KEYS) {
    if (SAVED_ENV[k] === undefined) delete envRecord[k];
    else envRecord[k] = SAVED_ENV[k];
  }
});

describe("demo mode guards", () => {
  it("is OFF by default and only ON when DEMO_MODE=1", () => {
    expect(isDemoMode()).toBe(false);
    process.env.DEMO_MODE = "0";
    expect(isDemoMode()).toBe(false);
    process.env.DEMO_MODE = "true";
    expect(isDemoMode()).toBe(false);
    process.env.DEMO_MODE = "1";
    expect(isDemoMode()).toBe(true);
  });

  it("toggles banner via DEMO_BANNER=0", () => {
    process.env.DEMO_MODE = "1";
    expect(isDemoBannerEnabled()).toBe(true);
    process.env.DEMO_BANNER = "0";
    expect(isDemoBannerEnabled()).toBe(false);
  });

  it("validates DEMO_TODAY format", () => {
    process.env.DEMO_MODE = "1";
    process.env.DEMO_TODAY = "2026-10-15";
    expect(getDemoTodayOverride()).toBe("2026-10-15");
    process.env.DEMO_TODAY = "2026-02-30";
    expect(getDemoTodayOverride()).toBeNull();
    process.env.DEMO_TODAY = "not-a-date";
    expect(getDemoTodayOverride()).toBeNull();
  });

  it("allows clean local demo environment", () => {
    process.env.DEMO_MODE = "1";
    expect(() => assertDemoModeSafe(null)).not.toThrow();
  });

  it("refuses APP_ENV=production", () => {
    process.env.DEMO_MODE = "1";
    process.env.APP_ENV = "production";
    expect(() => assertDemoModeSafe(null)).toThrow(/DEMO_MODE_REFUSED/);
  });

  it("refuses Cloudflare Workers runtime indicators", () => {
    process.env.DEMO_MODE = "1";
    process.env.CF_PAGES = "1";
    expect(() => assertDemoModeSafe(null)).toThrow(/DEMO_MODE_REFUSED/);
    delete process.env.CF_PAGES;

    process.env.CLOUDFLARE = "1";
    expect(() => assertDemoModeSafe(null)).toThrow(/DEMO_MODE_REFUSED/);
    delete process.env.CLOUDFLARE;

    const g = globalThis as Record<string, unknown>;
    g.WebSocketPair = function FakeWebSocketPair() {};
    try {
      expect(() => assertDemoModeSafe(null)).toThrow(/DEMO_MODE_REFUSED/);
    } finally {
      delete g.WebSocketPair;
    }
  });

  it("refuses Cloudflare Worker bindings", () => {
    process.env.DEMO_MODE = "1";
    expect(() => assertDemoModeSafe({ ASSETS: {} })).toThrow(/DEMO_MODE_REFUSED/);
    expect(() => assertDemoModeSafe({ APP_ENV: "production" })).toThrow(/DEMO_MODE_REFUSED/);
    expect(() => assertDemoModeSafe({ DATABASE_URL: "postgres://neon" })).toThrow(
      /DEMO_MODE_REFUSED/,
    );
  });

  it("refuses any external database or Neon Auth URL in process.env", () => {
    process.env.DEMO_MODE = "1";
    for (const key of [
      "DATABASE_URL",
      "DATABASE_URL_UNPOOLED",
      "TEST_DATABASE_URL",
      "NEON_AUTH_BASE_URL",
    ] as const) {
      process.env[key] = "https://example.neon.tech/db";
      expect(() => assertDemoModeSafe(null)).toThrow(/DEMO_MODE_REFUSED/);
      delete process.env[key];
    }
  });
});

describe("PGlite demo engine", () => {
  it("runs all real migrations, mark_attended, undo_attendance, and append-only ledger trigger", async () => {
    process.env.DEMO_MODE = "1";
    process.env.DEMO_DATA_DIR = "memory://";
    process.env.DEMO_TODAY = "2026-10-15";

    const holder = getDemoPgHolder();
    await migratePglite(holder.client);
    const { db } = createDemoRequestDb();

    const [spec] = await db
      .insert(specialists)
      .values({ name: "د. اختبار", specialty: "طب نفسي", color: "#9A7208" })
      .returning();
    const [svc] = await db
      .insert(services)
      .values({ name: "جلسة اختبار", category: "طب نفسي", price: "300.00", durationMinutes: 60 })
      .returning();
    await db
      .insert(specialistServices)
      .values({ specialistId: spec.id, serviceId: svc.id, specialistShare: "180.00" });
    const [client] = await db
      .insert(clients)
      .values({ fullName: "عميل اختبار", phone: "01000000001" })
      .returning();
    const [appt] = await db
      .insert(appointments)
      .values({
        clientId: client.id,
        specialistId: spec.id,
        serviceId: svc.id,
        startsAt: new Date("2026-10-15T12:00:00Z"),
        endsAt: new Date("2026-10-15T13:00:00Z"),
      })
      .returning();

    // Mark attended with 20 EGP discount -> final 280, specialist 180, center 100
    await db.execute(sql`SELECT mark_attended(${appt.id}::uuid, 20, 0, NULL)`);

    const balRes = await db.execute(
      sql`SELECT balance::text FROM client_balances WHERE client_id = ${client.id}::uuid`,
    );
    const rows = (balRes as unknown as { rows: Array<{ balance: string }> }).rows;
    expect(rows[0]?.balance).toBe("-280.00");

    // Verify DEMO_TODAY was respected on attended_at
    const sessRes = await db.execute(
      sql`SELECT to_char(attended_at AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD') AS day, snapshot_center_share::text FROM sessions WHERE appointment_id = ${appt.id}::uuid`,
    );
    const sessRows = (sessRes as unknown as { rows: Array<{ day: string; snapshot_center_share: string }> }).rows;
    expect(sessRows[0]?.day).toBe("2026-10-15");
    expect(sessRows[0]?.snapshot_center_share).toBe("100.00");

    // Verify append-only trigger still blocks DELETE (Drizzle puts PG message on error.cause)
    let deleteErr: unknown = null;
    try {
      await db.execute(sql`DELETE FROM ledger_entries`);
    } catch (e) {
      deleteErr = e;
    }
    expect(deleteErr).toBeTruthy();
    const causeMsg = String(
      (deleteErr as { cause?: { message?: string }; message?: string })?.cause?.message ??
        (deleteErr as { message?: string })?.message ??
        "",
    );
    expect(causeMsg).toMatch(/append-only/);

    // Undo attendance restores balance to 0.00
    await db.execute(sql`SELECT undo_attendance(${appt.id}::uuid)`);
    const balAfter = await db.execute(
      sql`SELECT balance::text FROM client_balances WHERE client_id = ${client.id}::uuid`,
    );
    const afterRows = (balAfter as unknown as { rows: Array<{ balance: string }> }).rows;
    expect(afterRows[0]?.balance).toBe("0.00");
  });
});
