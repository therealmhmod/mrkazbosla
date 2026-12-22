import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import {
  appointments,
  assessmentReports,
  clients,
  payments,
  services,
  sessions,
  specialistServices,
  specialists,
} from "@/db";
import { getClientTimeline } from "@/db/queries/timeline";

import { closeTestDb, getTestDb } from "./test-db";

afterAll(async () => {
  await closeTestDb();
});

const stamp = `${Date.now()}`;

describe("client_timeline_events view", () => {
  it("unifies registration, payments, attendances and assessments in order", async () => {
    const { db } = getTestDb();
    const [specialist] = await db
      .insert(specialists)
      .values({ name: `أخصائي مسار ${stamp}`, active: true })
      .returning({ id: specialists.id });
    const [service] = await db
      .insert(services)
      .values({ name: `خدمة مسار ${stamp}`, price: "220.00", durationMinutes: 60, isAssessment: true })
      .returning({ id: services.id });
    await db.insert(specialistServices).values({
      specialistId: specialist.id,
      serviceId: service.id,
      specialistShare: "110.00",
    });
    const [client] = await db
      .insert(clients)
      .values({ fullName: `عميل مسار ${stamp}`, phone: `0100${stamp.slice(-7)}` })
      .returning({ id: clients.id });

    await db.insert(payments).values({
      clientId: client.id,
      amount: "440.00",
      method: "cash",
      kind: "deposit",
    });

    const [appt] = await db
      .insert(appointments)
      .values({
        clientId: client.id,
        specialistId: specialist.id,
        serviceId: service.id,
        startsAt: new Date("2027-04-03T10:00:00Z"),
        endsAt: new Date("2027-04-03T11:00:00Z"),
        status: "scheduled",
      })
      .returning({ id: appointments.id });
    const rows = await db.execute(
      sql`SELECT mark_attended(${appt.id}::uuid) AS session_id`,
    );
    const sessionId = String((rows[0] as { session_id: unknown }).session_id);
    await db.insert(assessmentReports).values({
      sessionId,
      clientId: client.id,
      testName: "اختبار ذكاء",
      resultSummary: "ضمن المتوسط",
    });

    const [other] = await db
      .insert(appointments)
      .values({
        clientId: client.id,
        specialistId: specialist.id,
        serviceId: service.id,
        startsAt: new Date("2027-04-04T10:00:00Z"),
        endsAt: new Date("2027-04-04T11:00:00Z"),
        status: "no_show",
      })
      .returning({ id: appointments.id });
    expect(other?.id).toBeTruthy();

    const events = await getClientTimeline(db, client.id);
    const types = events.map((e) => e.eventType);
    expect(types).toContain("registration");
    expect(types).toContain("payment");
    expect(types).toContain("attended");
    expect(types).toContain("assessment");
    expect(types).toContain("no_show");
    const times = events.map((e) => e.eventAt.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    const assessment = events.find((e) => e.eventType === "assessment");
    expect(assessment?.label).toBe("اختبار ذكاء");
    expect(assessment?.specialistId).toBe(specialist.id);

    // The session row exists for the joined report (FK sanity).
    const [session] = await db.select().from(sessions).where(eq(sessions.id, sessionId));
    expect(session?.clientId).toBe(client.id);
  });
});
