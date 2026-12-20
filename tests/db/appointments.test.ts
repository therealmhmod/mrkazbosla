import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { appointments, clients, services, specialistHours, specialists } from "@/db";
import { cairoLocalToInstant } from "@/lib/dates";
import { checkWorkingHours } from "@/lib/working-hours";

import { closeTestDb, getTestDb } from "./test-db";

afterAll(async () => {
  await closeTestDb();
});

const stamp = `${Date.now()}`;

async function fixture() {
  const { db } = getTestDb();
  const [specialist] = await db
    .insert(specialists)
    .values({ name: `أخصائي مواعيد ${stamp}`, specialty: "اختبار", active: true })
    .returning({ id: specialists.id });
  const [otherSpecialist] = await db
    .insert(specialists)
    .values({ name: `أخصائي آخر ${stamp}`, specialty: "اختبار", active: true })
    .returning({ id: specialists.id });
  const [service] = await db
    .insert(services)
    .values({ name: `خدمة مواعيد ${stamp}`, category: "اختبار", price: "100.00", durationMinutes: 60 })
    .returning({ id: services.id });
  const [client] = await db
    .insert(clients)
    .values({ fullName: `عميل مواعيد ${stamp}`, phone: `0100${stamp.slice(-7)}` })
    .returning({ id: clients.id });
  await db.insert(specialistHours).values([
    // Saturday 2027-01-02 (dow 6), Sunday 2027-01-03 (dow 0)
    { specialistId: specialist.id, dayOfWeek: 6, startTime: "10:00", endTime: "16:00", isDayOff: false },
    { specialistId: specialist.id, dayOfWeek: 0, startTime: "10:00", endTime: "20:00", isDayOff: false },
  ]);
  return { db, specialist, otherSpecialist, service, client };
}

const DATE = "2027-01-02"; // Saturday

describe("appointment overlap exclusion (DB level)", () => {
  it("rejects an overlapping appointment for the same specialist", async () => {
    const { db, specialist, service, client } = await fixture();
    const startsAt = cairoLocalToInstant(DATE, "14:00");
    const endsAt = cairoLocalToInstant(DATE, "15:00");
    await db.insert(appointments).values({
      clientId: client.id,
      specialistId: specialist.id,
      serviceId: service.id,
      startsAt,
      endsAt,
      status: "scheduled",
    });
    await expect(
      db.insert(appointments).values({
        clientId: client.id,
        specialistId: specialist.id,
        serviceId: service.id,
        startsAt: cairoLocalToInstant(DATE, "14:30"),
        endsAt: cairoLocalToInstant(DATE, "15:30"),
        status: "scheduled",
      }),
    ).rejects.toThrow();
  });

  it("allows the same time for a different specialist and for cancelled rows", async () => {
    const { db, specialist, otherSpecialist, service, client } = await fixture();
    const startsAt = cairoLocalToInstant(DATE, "14:00");
    const endsAt = cairoLocalToInstant(DATE, "15:00");
    await db.insert(appointments).values({
      clientId: client.id,
      specialistId: specialist.id,
      serviceId: service.id,
      startsAt,
      endsAt,
      status: "scheduled",
    });
    // Different specialist, same time: allowed.
    await db.insert(appointments).values({
      clientId: client.id,
      specialistId: otherSpecialist.id,
      serviceId: service.id,
      startsAt,
      endsAt,
      status: "scheduled",
    });
    // Cancelled overlapping row for the first specialist: allowed (superseded).
    await db.insert(appointments).values({
      clientId: client.id,
      specialistId: specialist.id,
      serviceId: service.id,
      startsAt: cairoLocalToInstant(DATE, "14:15"),
      endsAt: cairoLocalToInstant(DATE, "14:45"),
      status: "cancelled",
    });
    const rows = await db
      .select()
      .from(appointments)
      .where(eq(appointments.clientId, client.id));
    expect(rows.length).toBeGreaterThanOrEqual(3);
  });

  it("working-hours helper reads the stored Saturday window", async () => {
    const { db, specialist } = await fixture();
    const rows = await db
      .select()
      .from(specialistHours)
      .where(eq(specialistHours.specialistId, specialist.id));
    expect(checkWorkingHours(rows, DATE, "14:00", "15:00").ok).toBe(true);
    expect(checkWorkingHours(rows, DATE, "09:00", "10:00").ok).toBe(false);
  });
});
