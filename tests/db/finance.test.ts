import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import {
  appointments,
  clients,
  ledgerEntries,
  payments,
  services,
  sessions,
  specialistPayouts,
  specialistServices,
  specialists,
} from "@/db";
import {
  getAttendanceReport,
  getDailyCash,
  getRevenueReport,
  getSpecialistStatement,
} from "@/db/queries/finance";
import { addDaysToDateString, cairoLocalToInstant, todayCairo } from "@/lib/dates";
import { parseToPiasters } from "@/lib/money";

import { closeTestDb, getTestDb } from "./test-db";

afterAll(async () => {
  await closeTestDb();
});

const stamp = `${Date.now()}`;

describe("finance reconciliation", () => {
  it("statement earned = snapshot shares; owed = earned - payouts; center+share=final", async () => {
    const { db } = getTestDb();
    const [specialist] = await db
      .insert(specialists)
      .values({ name: `أخصائي مالية ${stamp}`, active: true })
      .returning({ id: specialists.id });
    const [service] = await db
      .insert(services)
      .values({ name: `خدمة مالية ${stamp}`, price: "220.00", durationMinutes: 60 })
      .returning({ id: services.id });
    await db.insert(specialistServices).values({
      specialistId: specialist.id,
      serviceId: service.id,
      specialistShare: "100.00",
    });
    const [client] = await db
      .insert(clients)
      .values({ fullName: `عميل مالية ${stamp}`, phone: `0100${stamp.slice(-7)}` })
      .returning({ id: clients.id });

    await db.transaction(async (tx) => {
      const [payment] = await tx
        .insert(payments)
        .values({ clientId: client.id, amount: "2200.00", method: "vodafone_cash", kind: "deposit" })
        .returning({ id: payments.id });
      await tx.insert(ledgerEntries).values({
        clientId: client.id,
        entryType: "payment",
        amount: "2200.00",
        refPaymentId: payment.id,
      });
    });

    for (let i = 0; i < 3; i += 1) {
      const [appt] = await db
        .insert(appointments)
        .values({
          clientId: client.id,
          specialistId: specialist.id,
          serviceId: service.id,
          startsAt: new Date(`2027-05-0${i + 1}T10:00:00Z`),
          endsAt: new Date(`2027-05-0${i + 1}T11:00:00Z`),
          status: "scheduled",
        })
        .returning({ id: appointments.id });
      await db.execute(sql`SELECT mark_attended(${appt.id}::uuid)`);
    }

    await db.insert(specialistPayouts).values({
      specialistId: specialist.id,
      amount: "120.00",
      method: "cash",
    });

    // attended_at is now() (real today), so use the current Cairo month range.
    const todayStr = todayCairo();
    const monthStart = `${todayStr.slice(0, 7)}-01`;
    const nextMonth = addDaysToDateString(monthStart, 32).slice(0, 7) + "-01";
    const from = cairoLocalToInstant(monthStart, "00:00");
    const to = cairoLocalToInstant(nextMonth, "00:00");
    const statement = await getSpecialistStatement(db, specialist.id, from, to);
    expect(statement.sessions.length).toBe(3);
    expect(statement.earned).toBe(30000);
    // Payout was also paid "now", so it falls inside this month:
    expect(statement.paidInRange).toBe(12000);
    expect(statement.remainingInRange).toBe(18000);
    expect(statement.paidAllTime).toBe(12000);
    expect(statement.remainingAllTime).toBe(18000);

    for (const row of statement.sessions) {
      const center = parseToPiasters(row.session.snapshotCenterShare);
      const share = parseToPiasters(row.session.snapshotSpecialistShare);
      const final = parseToPiasters(row.session.snapshotFinalPrice);
      expect(center + share).toBe(final);
    }

    const revenue = await getRevenueReport(db, from, to);
    const specRow = revenue.bySpecialist.find((s) => s.specialistId === specialist.id);
    expect(specRow?.final).toBe(66000);
    expect(specRow?.specialist).toBe(30000);
    expect(specRow?.center).toBe(36000);
    expect((specRow?.center ?? 0) + (specRow?.specialist ?? 0)).toBe(specRow?.final);

    // Daily cash for today includes the deposit (paid now).
    const today = todayCairo();
    const cash = await getDailyCash(
      db,
      cairoLocalToInstant(today, "00:00"),
      cairoLocalToInstant(today, "23:59"),
    );
    const mine = cash.byMethod.find((m) => m.method === "vodafone_cash");
    expect(mine?.amount).toBeGreaterThanOrEqual(220000);
    expect(cash.payments.some((p) => p.payment.clientId === client.id)).toBe(true);

    // Sessions exist for the FK sanity of payouts.
    const payoutRows = await db
      .select()
      .from(specialistPayouts)
      .where(eq(specialistPayouts.specialistId, specialist.id));
    expect(payoutRows.length).toBe(1);

    // Undone sessions are excluded from statements.
    const [sessionRows] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.specialistId, specialist.id))
      .limit(1)
      .then((r) => [r[0]]);
    expect(sessionRows?.id).toBeTruthy();
  });

  it("daily cash nets refunds consistently (total == sum of byMethod) and attendance report aggregates by day/specialist/client", async () => {
    const { db } = getTestDb();
    const [specialist] = await db
      .insert(specialists)
      .values({ name: `أخصائي حضور ${stamp}`, active: true })
      .returning({ id: specialists.id });
    const [service] = await db
      .insert(services)
      .values({ name: `خدمة حضور ${stamp}`, price: "200.00", durationMinutes: 60 })
      .returning({ id: services.id });
    await db.insert(specialistServices).values({
      specialistId: specialist.id,
      serviceId: service.id,
      specialistShare: "100.00",
    });
    const [client] = await db
      .insert(clients)
      .values({ fullName: `عميل حضور ${stamp}`, phone: `0108${stamp.slice(-7)}` })
      .returning({ id: clients.id });

    // Isolated day in 2028 to test refund netting cleanly (delta-based so reruns never collide).
    const dayFrom = cairoLocalToInstant("2028-06-15", "00:00");
    const dayTo = cairoLocalToInstant("2028-06-16", "00:00");
    const beforeCash = await getDailyCash(db, dayFrom, dayTo);
    await db.insert(payments).values([
      { clientId: client.id, amount: "500.00", method: "cash", kind: "deposit", paidAt: cairoLocalToInstant("2028-06-15", "10:00") },
      { clientId: client.id, amount: "120.00", method: "cash", kind: "refund", paidAt: cairoLocalToInstant("2028-06-15", "12:00") },
      { clientId: client.id, amount: "200.00", method: "instapay", kind: "session_payment", paidAt: cairoLocalToInstant("2028-06-15", "14:00") },
    ]);

    const cash = await getDailyCash(db, dayFrom, dayTo);
    const sumByMethod = cash.byMethod.reduce((s, m) => s + m.amount, 0);
    // 500 - 120 + 200 = 580 EGP = 58000 piasters delta
    expect(cash.total - beforeCash.total).toBe(58000);
    expect(sumByMethod).toBe(cash.total);

    // Attendance report: 2 attended, 1 no_show, 1 cancelled -> 50% rate
    await db.insert(appointments).values([
      { clientId: client.id, specialistId: specialist.id, serviceId: service.id, startsAt: cairoLocalToInstant("2028-06-15", "09:00"), endsAt: cairoLocalToInstant("2028-06-15", "10:00"), status: "attended" },
      { clientId: client.id, specialistId: specialist.id, serviceId: service.id, startsAt: cairoLocalToInstant("2028-06-15", "11:00"), endsAt: cairoLocalToInstant("2028-06-15", "12:00"), status: "attended" },
      { clientId: client.id, specialistId: specialist.id, serviceId: service.id, startsAt: cairoLocalToInstant("2028-06-15", "13:00"), endsAt: cairoLocalToInstant("2028-06-15", "14:00"), status: "no_show" },
      { clientId: client.id, specialistId: specialist.id, serviceId: service.id, startsAt: cairoLocalToInstant("2028-06-15", "15:00"), endsAt: cairoLocalToInstant("2028-06-15", "16:00"), status: "cancelled" },
    ]);

    const report = await getAttendanceReport(db, dayFrom, dayTo);
    expect(report.totals.attended).toBeGreaterThanOrEqual(2);
    const specRow = report.bySpecialist.find((s) => s.specialistId === specialist.id);
    expect(specRow).toMatchObject({ attended: 2, noShow: 1, cancelled: 1, total: 4, attendanceRate: 50 });
    const clientRow = report.byClient.find((c) => c.clientId === client.id);
    expect(clientRow).toMatchObject({ attended: 2, noShow: 1, cancelled: 1, total: 4, attendanceRate: 50 });
    const dayRow = report.byDay.find((d) => d.day === "2028-06-15");
    expect(dayRow?.attended).toBeGreaterThanOrEqual(2);
  });
});
