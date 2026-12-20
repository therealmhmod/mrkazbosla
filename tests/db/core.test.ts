import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { auditLog, clients, specialistHours, specialists } from "@/db";
import { getSpecialistServiceMatrix } from "@/db/queries/catalog";
import { getClientById, searchClientsByNameOrPhone } from "@/db/queries/clients";
import { writeAudit } from "@/lib/audit";
import { centerSharePiasters, parseToPiasters } from "@/lib/money";

import { closeTestDb, getTestDb } from "./test-db";

afterAll(async () => {
  await closeTestDb();
});

const stamp = `${Date.now()}`;

function uniqueName(prefix: string): string {
  return `${prefix} ${stamp}`;
}

describe("core schema on the test branch", () => {
  it("creates a client, finds it by name and phone search, archives without deleting", async () => {
    const { db } = getTestDb();
    const name = uniqueName("عميل اختبار");
    const phone = `0100${stamp.slice(-7)}`;
    const [row] = await db
      .insert(clients)
      .values({ fullName: name, phone, isChild: false, status: "active" })
      .returning({ id: clients.id });
    expect(row.id).toBeTruthy();

    const byName = await searchClientsByNameOrPhone(db, name);
    expect(byName.some((c) => c.id === row.id)).toBe(true);
    const byPhone = await searchClientsByNameOrPhone(db, phone);
    expect(byPhone.some((c) => c.id === row.id)).toBe(true);

    await db
      .update(clients)
      .set({ archivedAt: new Date(), status: "inactive" })
      .where(eq(clients.id, row.id));
    const archived = await getClientById(db, row.id);
    expect(archived?.archivedAt).toBeTruthy();
    const afterArchiveSearch = await searchClientsByNameOrPhone(db, name);
    expect(afterArchiveSearch.some((c) => c.id === row.id)).toBe(false);
  });

  it("stores a fixed specialist share and derives the center share", async () => {
    const { db } = getTestDb();
    const [specialist] = await db
      .insert(specialists)
      .values({ name: uniqueName("أخصائي اختبار"), specialty: "اختبار", active: true })
      .returning({ id: specialists.id });

    // Use any existing service from migrations/seed-independent state: create one.
    const { services } = await import("@/db");
    const [service] = await db
      .insert(services)
      .values({ name: uniqueName("خدمة اختبار"), category: "اختبارات", price: "220.00", durationMinutes: 60 })
      .returning({ id: services.id, price: services.price });
    const { specialistServices } = await import("@/db");
    await db.insert(specialistServices).values({
      specialistId: specialist.id,
      serviceId: service.id,
      specialistShare: "100.00",
    });

    const matrix = await getSpecialistServiceMatrix(db, specialist.id);
    const found = matrix.find((r) => r.service.id === service.id);
    expect(found?.available).toBe(true);
    const price = parseToPiasters(found?.service.price ?? "0");
    const share = parseToPiasters(found?.specialistShare ?? "0");
    expect(share).toBe(10000);
    expect(centerSharePiasters(price, share)).toBe(12000);
  });

  it("enforces one hours row per specialist per day", async () => {
    const { db } = getTestDb();
    const [specialist] = await db
      .insert(specialists)
      .values({ name: uniqueName("أخصائي ساعات") })
      .returning({ id: specialists.id });
    await db.insert(specialistHours).values({
      specialistId: specialist.id,
      dayOfWeek: 6,
      startTime: "10:00",
      endTime: "16:00",
      isDayOff: false,
    });
    await expect(
      db.insert(specialistHours).values({
        specialistId: specialist.id,
        dayOfWeek: 6,
        isDayOff: true,
      }),
    ).rejects.toThrow();
  });

  it("writes audit rows through the shared helper", async () => {
    const { db } = getTestDb();
    await writeAudit(
      db,
      { id: "test-user", email: "staff@example.com", name: "Staff" },
      {
        action: "client.create",
        entity: "client",
        entityId: "00000000-0000-0000-0000-000000000001",
        summary: { status: "new" },
      },
    );
    const rows = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.actorId, "test-user"));
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows[0]?.summary)).not.toContain("0100");
  });
});
