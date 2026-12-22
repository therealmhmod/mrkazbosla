import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import {
  appointments,
  assessmentReports,
  clients,
  getRows,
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
    const res = await db.execute(
      sql`SELECT mark_attended(${appt.id}::uuid) AS session_id`,
    );
    const sessionId = String(getRows<{ session_id: unknown }>(res)[0]!.session_id);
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

  it("filters by optional Cairo date range (none, only from, only to, both, equal, reversed, malformed, 23:59/00:00 boundaries, DST)", async () => {
    const { db } = getTestDb();
    const [client] = await db
      .insert(clients)
      .values({ fullName: `عميل نطاق مسار ${stamp}`, phone: `0109${stamp.slice(-7)}` })
      .returning({ id: clients.id });

    // Winter (UTC+2):
    // 2026-01-10 23:59:00 Cairo = 2026-01-10T21:59:00Z
    // 2026-01-11 00:00:00 Cairo = 2026-01-10T22:00:00Z
    // Summer DST (UTC+3):
    // 2026-07-15 23:59:00 Cairo = 2026-07-15T20:59:00Z
    // 2026-07-16 00:00:00 Cairo = 2026-07-15T21:00:00Z
    await db.insert(payments).values([
      { clientId: client.id, amount: "100.00", method: "cash", kind: "deposit", paidAt: new Date("2026-01-10T21:59:00.000Z") },
      { clientId: client.id, amount: "200.00", method: "cash", kind: "deposit", paidAt: new Date("2026-01-10T22:00:00.000Z") },
      { clientId: client.id, amount: "300.00", method: "cash", kind: "deposit", paidAt: new Date("2026-07-15T20:59:00.000Z") },
      { clientId: client.id, amount: "400.00", method: "cash", kind: "deposit", paidAt: new Date("2026-07-15T21:00:00.000Z") },
    ]);

    // 1. No range -> returns all 4 payments
    const all = await getClientTimeline(db, client.id, { types: ["payment"] });
    expect(all.map((e) => e.amount)).toEqual(["100.00", "200.00", "300.00", "400.00"]);

    // 2. Only from (winter boundary 2026-01-11 00:00 Cairo excludes 23:59 of Jan 10)
    const onlyFrom = await getClientTimeline(db, client.id, { from: "2026-01-11", types: ["payment"] });
    expect(onlyFrom.map((e) => e.amount)).toEqual(["200.00", "300.00", "400.00"]);

    // 3. Only to (winter boundary 2026-01-10 23:59:59.999 Cairo excludes 00:00 of Jan 11)
    const onlyTo = await getClientTimeline(db, client.id, { to: "2026-01-10", types: ["payment"] });
    expect(onlyTo.map((e) => e.amount)).toEqual(["100.00"]);

    // 4. Equal dates (single day, summer DST 2026-07-15 includes 23:59 Cairo, excludes 00:00 Jul 16)
    const singleDayDst = await getClientTimeline(db, client.id, {
      from: "2026-07-15",
      to: "2026-07-15",
      types: ["payment"],
    });
    expect(singleDayDst.map((e) => e.amount)).toEqual(["300.00"]);

    // 5. Both bounds inclusive
    const both = await getClientTimeline(db, client.id, {
      from: "2026-01-11",
      to: "2026-07-15",
      types: ["payment"],
    });
    expect(both.map((e) => e.amount)).toEqual(["200.00", "300.00"]);

    // 6. Reversed (from > to) -> returns [] without error
    const reversed = await getClientTimeline(db, client.id, {
      from: "2026-07-16",
      to: "2026-01-10",
      types: ["payment"],
    });
    expect(reversed).toEqual([]);

    // 7. Malformed dates -> ignored safely, returns all
    const malformed = await getClientTimeline(db, client.id, {
      from: "9999-99-99",
      to: "garbage",
      types: ["payment"],
    });
    expect(malformed.map((e) => e.amount)).toEqual(["100.00", "200.00", "300.00", "400.00"]);

    // 8. Range with zero events -> empty array, no error
    const empty = await getClientTimeline(db, client.id, {
      from: "2025-01-01",
      to: "2025-01-31",
      types: ["payment"],
    });
    expect(empty).toEqual([]);
  });
});
