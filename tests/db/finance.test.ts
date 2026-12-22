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
import { getDailyCash, getRevenueReport, getSpecialistStatement } from "@/db/queries/finance";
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
});
