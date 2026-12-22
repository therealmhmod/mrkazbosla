import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import {
  appointments,
  clients,
  followups,
  services,
  settings,
  specialistServices,
  specialists,
} from "@/db";
import { addDaysToDateString, cairoDateString } from "@/lib/dates";

import { closeTestDb, getTestDb } from "./test-db";

afterAll(async () => {
  await closeTestDb();
});

const stamp = `${Date.now()}`;

describe("weekly follow-up creation", () => {
  it("creates exactly one follow-up per client per week, due the next day by default", async () => {
    const { db } = getTestDb();
    // Pin the delay explicitly (the settings E2E journey changes it on this branch).
    await db
      .insert(settings)
      .values({ key: "followup_delay_days", value: "1" })
      .onConflictDoUpdate({ target: settings.key, set: { value: "1" } });
    const [specialist] = await db
      .insert(specialists)
      .values({ name: `أخصائي متابعة ${stamp}`, active: true })
      .returning({ id: specialists.id });
    const [service] = await db
      .insert(services)
      .values({ name: `خدمة متابعة ${stamp}`, price: "100.00", durationMinutes: 60 })
      .returning({ id: services.id });
    await db.insert(specialistServices).values({
      specialistId: specialist.id,
      serviceId: service.id,
      specialistShare: "50.00",
    });
    const [client] = await db
      .insert(clients)
      .values({ fullName: `عميل متابعة ${stamp}`, phone: `0100${stamp.slice(-7)}` })
      .returning({ id: clients.id });

    async function bookAndAttend(hour: number) {
      const [appt] = await db
        .insert(appointments)
        .values({
          clientId: client.id,
          specialistId: specialist.id,
          serviceId: service.id,
          startsAt: new Date(`2027-03-0${hour}T10:00:00Z`),
          endsAt: new Date(`2027-03-0${hour}T11:00:00Z`),
          status: "scheduled",
        })
        .returning({ id: appointments.id });
      await db.execute(sql`SELECT mark_attended(${appt.id}::uuid)`);
    }

    await bookAndAttend(1);
    await bookAndAttend(2);

    const rows = await db.select().from(followups).where(eq(followups.clientId, client.id));
    expect(rows.length).toBe(1);
    const expectedDue = addDaysToDateString(cairoDateString(new Date()), 1);
    expect(rows[0]?.dueDate).toBe(expectedDue);
    expect(rows[0]?.status).toBe("pending");
  });
});
