import { asc, eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import {
  appointments,
  clients,
  followups,
  getRows,
  ledgerEntries,
  payments,
  services,
  sessions,
  specialistServices,
  specialists,
} from "@/db";
import { parseToPiasters } from "@/lib/money";

import { closeTestDb, getTestDb, type TestDb } from "./test-db";

afterAll(async () => {
  await closeTestDb();
});

const stamp = `${Date.now()}`;
let slotCounter = 0;

function nextSlot(): { startsAt: Date; endsAt: Date } {
  slotCounter += 1;
  const day = 10 + Math.ceil(slotCounter / 8);
  const hour = 9 + (slotCounter % 8);
  const startsAt = new Date(`2027-02-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:00:00Z`);
  return { startsAt, endsAt: new Date(startsAt.getTime() + 60 * 60000) };
}

async function makeSpecialist(db: TestDb, shareEgp: string, label: string) {
  const [specialist] = await db
    .insert(specialists)
    .values({ name: `أخصائي فوترة ${label} ${stamp}`, active: true })
    .returning({ id: specialists.id });
  return specialist.id;
}

async function makeClient(
  db: TestDb,
  label: string,
  defaultDiscount = "0.00",
): Promise<string> {
  const [client] = await db
    .insert(clients)
    .values({
      fullName: `عميل فوترة ${label} ${stamp}`,
      phone: `0100${stamp.slice(-7)}`,
      defaultDiscount,
    })
    .returning({ id: clients.id });
  return client.id;
}

async function makeService(db: TestDb, priceEgp = "220.00"): Promise<string> {
  const [service] = await db
    .insert(services)
    .values({ name: `خدمة فوترة ${stamp}`, category: "اختبار", price: priceEgp, durationMinutes: 60 })
    .returning({ id: services.id });
  return service.id;
}

async function offer(db: TestDb, specialistId: string, serviceId: string, shareEgp: string) {
  await db.insert(specialistServices).values({
    specialistId,
    serviceId,
    specialistShare: shareEgp,
  });
}

async function book(
  db: TestDb,
  clientId: string,
  specialistId: string,
  serviceId: string,
): Promise<string> {
  const { startsAt, endsAt } = nextSlot();
  const [row] = await db
    .insert(appointments)
    .values({ clientId, specialistId, serviceId, startsAt, endsAt, status: "scheduled" })
    .returning({ id: appointments.id });
  return row.id;
}

/** Mirror of the recordPayment action at SQL level (payment row + ledger credit). */
async function deposit(
  db: TestDb,
  clientId: string,
  amountEgp: string,
  restrictedSpecialistId: string | null = null,
) {
  await db.transaction(async (tx) => {
    const [payment] = await tx
      .insert(payments)
      .values({
        clientId,
        amount: amountEgp,
        method: "cash",
        kind: "deposit",
        restrictedSpecialistId,
      })
      .returning({ id: payments.id });
    await tx.insert(ledgerEntries).values({
      clientId,
      entryType: "payment",
      amount: amountEgp,
      fundSpecialistId: restrictedSpecialistId,
      refPaymentId: payment.id,
    });
  });
}

async function balanceOf(db: TestDb, clientId: string): Promise<number> {
  const res = await db.execute(
    sql`SELECT balance FROM client_balances WHERE client_id = ${clientId}`,
  );
  const rows = getRows<{ balance: unknown }>(res);
  return parseToPiasters(String(rows[0]!.balance));
}

async function fundPool(
  db: TestDb,
  clientId: string,
  fundSpecialistId: string | null,
): Promise<number> {
  const res = await db.execute(
    sql`SELECT fund_balance FROM client_fund_balances WHERE client_id = ${clientId} AND fund_specialist_id IS NOT DISTINCT FROM ${fundSpecialistId}`,
  );
  const rows = getRows<{ fund_balance: unknown }>(res);
  if (!rows.length) return 0;
  return parseToPiasters(String(rows[0]!.fund_balance));
}

async function markAttended(
  db: TestDb,
  appointmentId: string,
  discount: string | null = null,
  payNow = "0.00",
  payMethod: string | null = null,
): Promise<string> {
  const res = await db.execute(
    sql`SELECT mark_attended(${appointmentId}::uuid, ${discount}::numeric, ${payNow}::numeric, ${payMethod}::text) AS session_id`,
  );
  const rows = getRows<{ session_id: unknown }>(res);
  return String(rows[0]!.session_id);
}

describe("mark_attended money rules (PRD §4)", () => {
  it("normal charge: snapshots, ledger charge, follow-up created", async () => {
    const { db } = getTestDb();
    const specialistId = await makeSpecialist(db, "100.00", "أ");
    const serviceId = await makeService(db);
    await offer(db, specialistId, serviceId, "100.00");
    const clientId = await makeClient(db, "أ");
    await deposit(db, clientId, "2200.00");
    const appointmentId = await book(db, clientId, specialistId, serviceId);

    const sessionId = await markAttended(db, appointmentId);
    const [session] = await db.select().from(sessions).where(eq(sessions.id, sessionId));
    expect(session?.snapshotPrice).toBe("220.00");
    expect(session?.snapshotFinalPrice).toBe("220.00");
    expect(session?.snapshotSpecialistShare).toBe("100.00");
    expect(session?.snapshotCenterShare).toBe("120.00");
    expect(await balanceOf(db, clientId)).toBe(198000);

    const [appt] = await db.select().from(appointments).where(eq(appointments.id, appointmentId));
    expect(appt?.status).toBe("attended");
    const follow = await db.select().from(followups).where(eq(followups.clientId, clientId));
    expect(follow.length).toBe(1);
    expect(follow[0]?.status).toBe("pending");
  });

  it("discount: center absorbs it, specialist share unchanged", async () => {
    const { db } = getTestDb();
    const specialistId = await makeSpecialist(db, "100.00", "ب");
    const serviceId = await makeService(db);
    await offer(db, specialistId, serviceId, "100.00");
    const clientId = await makeClient(db, "ب", "20.00");
    await deposit(db, clientId, "2200.00");
    const appointmentId = await book(db, clientId, specialistId, serviceId);

    const sessionId = await markAttended(db, appointmentId);
    const [session] = await db.select().from(sessions).where(eq(sessions.id, sessionId));
    expect(session?.snapshotDiscount).toBe("20.00");
    expect(session?.snapshotFinalPrice).toBe("200.00");
    expect(session?.snapshotSpecialistShare).toBe("100.00");
    expect(session?.snapshotCenterShare).toBe("100.00");
    expect(await balanceOf(db, clientId)).toBe(200000);
  });

  it("same service, two specialists with different fixed shares", async () => {
    const { db } = getTestDb();
    const specA = await makeSpecialist(db, "100.00", "ج1");
    const specB = await makeSpecialist(db, "80.00", "ج2");
    const serviceId = await makeService(db);
    await offer(db, specA, serviceId, "100.00");
    await offer(db, specB, serviceId, "80.00");
    const clientId = await makeClient(db, "ج");
    await deposit(db, clientId, "2200.00");

    const s1 = await markAttended(db, await book(db, clientId, specA, serviceId));
    const s2 = await markAttended(db, await book(db, clientId, specB, serviceId));
    const [row1] = await db.select().from(sessions).where(eq(sessions.id, s1));
    const [row2] = await db.select().from(sessions).where(eq(sessions.id, s2));
    expect(row1?.snapshotCenterShare).toBe("120.00");
    expect(row2?.snapshotCenterShare).toBe("140.00");
    expect(await balanceOf(db, clientId)).toBe(220000 - 44000);
  });

  it("deposit then multiple sessions deducts each final price", async () => {
    const { db } = getTestDb();
    const specialistId = await makeSpecialist(db, "100.00", "د");
    const serviceId = await makeService(db);
    await offer(db, specialistId, serviceId, "100.00");
    const clientId = await makeClient(db, "د");
    await deposit(db, clientId, "2200.00");
    for (let i = 0; i < 3; i += 1) {
      await markAttended(db, await book(db, clientId, specialistId, serviceId));
    }
    expect(await balanceOf(db, clientId)).toBe(220000 - 66000);
  });

  it("restricted deposit is not consumed by another specialist, but covers its own", async () => {
    const { db } = getTestDb();
    const specA = await makeSpecialist(db, "100.00", "هـ1");
    const specB = await makeSpecialist(db, "100.00", "هـ2");
    const serviceId = await makeService(db);
    await offer(db, specA, serviceId, "100.00");
    await offer(db, specB, serviceId, "100.00");
    const clientId = await makeClient(db, "هـ");
    await deposit(db, clientId, "1000.00", specA);

    await markAttended(db, await book(db, clientId, specB, serviceId));
    expect(await fundPool(db, clientId, specA)).toBe(100000);
    expect(await fundPool(db, clientId, null)).toBe(-22000);
    expect(await balanceOf(db, clientId)).toBe(78000);

    await markAttended(db, await book(db, clientId, specA, serviceId));
    expect(await fundPool(db, clientId, specA)).toBe(78000);
    expect(await balanceOf(db, clientId)).toBe(56000);
  });

  it("insufficient balance becomes debt; pay-now at attendance settles to zero", async () => {
    const { db } = getTestDb();
    const specialistId = await makeSpecialist(db, "100.00", "و");
    const serviceId = await makeService(db);
    await offer(db, specialistId, serviceId, "100.00");

    const debtor = await makeClient(db, "و1");
    await markAttended(db, await book(db, debtor, specialistId, serviceId));
    expect(await balanceOf(db, debtor)).toBe(-22000);

    const payer = await makeClient(db, "و2");
    await markAttended(db, await book(db, payer, specialistId, serviceId), null, "220.00", "cash");
    expect(await balanceOf(db, payer)).toBe(0);
    const payerPayments = await db.select().from(payments).where(eq(payments.clientId, payer));
    expect(payerPayments.some((p) => p.kind === "session_payment")).toBe(true);
  });

  it("no-show and cancel charge nothing", async () => {
    const { db } = getTestDb();
    const specialistId = await makeSpecialist(db, "100.00", "ز");
    const serviceId = await makeService(db);
    await offer(db, specialistId, serviceId, "100.00");
    const clientId = await makeClient(db, "ز");
    await deposit(db, clientId, "500.00");

    const noShowId = await book(db, clientId, specialistId, serviceId);
    await db.execute(sql`SELECT mark_no_show(${noShowId}::uuid)`);
    const cancelId = await book(db, clientId, specialistId, serviceId);
    await db.execute(sql`SELECT cancel_appointment(${cancelId}::uuid, 'طلب العميل')`);

    expect(await balanceOf(db, clientId)).toBe(50000);
    const entries = await db
      .select()
      .from(ledgerEntries)
      .where(eq(ledgerEntries.clientId, clientId));
    expect(entries.filter((e) => e.entryType === "session_charge").length).toBe(0);
  });

  it("undo restores the balance via reversal entries and reschedules the appointment", async () => {
    const { db } = getTestDb();
    const specialistId = await makeSpecialist(db, "100.00", "ح");
    const serviceId = await makeService(db);
    await offer(db, specialistId, serviceId, "100.00");
    const clientId = await makeClient(db, "ح");
    await deposit(db, clientId, "2200.00");
    const appointmentId = await book(db, clientId, specialistId, serviceId);
    await markAttended(db, appointmentId);
    expect(await balanceOf(db, clientId)).toBe(198000);

    await db.execute(sql`SELECT undo_attendance(${appointmentId}::uuid)`);
    expect(await balanceOf(db, clientId)).toBe(220000);
    const [appt] = await db.select().from(appointments).where(eq(appointments.id, appointmentId));
    expect(appt?.status).toBe("scheduled");
    const entries = await db
      .select()
      .from(ledgerEntries)
      .where(eq(ledgerEntries.clientId, clientId))
      .orderBy(asc(ledgerEntries.seq));
    expect(entries.some((e) => e.entryType === "reversal")).toBe(true);
    const follow = await db.select().from(followups).where(eq(followups.clientId, clientId));
    expect(follow.length).toBe(0);
  });

  it("double attendance on the same appointment is rejected; parallel calls charge once", async () => {
    const { db } = getTestDb();
    const specialistId = await makeSpecialist(db, "100.00", "ط");
    const serviceId = await makeService(db);
    await offer(db, specialistId, serviceId, "100.00");
    const clientId = await makeClient(db, "ط");
    await deposit(db, clientId, "2200.00");
    const appointmentId = await book(db, clientId, specialistId, serviceId);

    const results = await Promise.allSettled([
      markAttended(db, appointmentId),
      markAttended(db, appointmentId),
    ]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
    expect(results.filter((r) => r.status === "rejected").length).toBe(1);
    expect(await balanceOf(db, clientId)).toBe(198000);
    await expect(markAttended(db, appointmentId)).rejects.toThrow();
  });

  it("price/share changes afterwards never alter past sessions", async () => {
    const { db } = getTestDb();
    const specialistId = await makeSpecialist(db, "100.00", "ي");
    const serviceId = await makeService(db);
    await offer(db, specialistId, serviceId, "100.00");
    const clientId = await makeClient(db, "ي");
    await deposit(db, clientId, "2200.00");
    const sessionId = await markAttended(db, await book(db, clientId, specialistId, serviceId));

    await db.update(services).set({ price: "999.00" }).where(eq(services.id, serviceId));
    await db
      .update(specialistServices)
      .set({ specialistShare: "500.00" })
      .where(eq(specialistServices.specialistId, specialistId));

    const [session] = await db.select().from(sessions).where(eq(sessions.id, sessionId));
    expect(session?.snapshotPrice).toBe("220.00");
    expect(session?.snapshotSpecialistShare).toBe("100.00");
    expect(await balanceOf(db, clientId)).toBe(198000);
  });

  it("ledger UPDATE and DELETE are rejected by the append-only trigger", async () => {
    const { db } = getTestDb();
    const clientId = await makeClient(db, "ك");
    await deposit(db, clientId, "100.00");
    await expect(
      db.execute(sql`UPDATE ledger_entries SET amount = 0 WHERE client_id = ${clientId}`),
    ).rejects.toThrow();
    await expect(
      db.execute(sql`DELETE FROM ledger_entries WHERE client_id = ${clientId}`),
    ).rejects.toThrow();
    expect(await balanceOf(db, clientId)).toBe(10000);
  });

  it("property: balance view always equals the ledger sum over a seeded random sequence", async () => {
    const { db } = getTestDb();
    const specA = await makeSpecialist(db, "100.00", "ل1");
    const specB = await makeSpecialist(db, "80.00", "ل2");
    const serviceId = await makeService(db);
    await offer(db, specA, serviceId, "100.00");
    await offer(db, specB, serviceId, "80.00");
    const clientId = await makeClient(db, "ل", "10.00");

    // Deterministic PRNG (mulberry32, fixed seed).
    let state = 42;
    const rand = () => {
      state |= 0;
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const specialistsCycle = [specA, specB];
    for (let step = 0; step < 30; step += 1) {
      const pick = rand();
      if (pick < 0.4) {
        const amount = `${50 + Math.floor(rand() * 20) * 10}.00`;
        const restricted = rand() < 0.35 ? specialistsCycle[Math.floor(rand() * 2)]! : null;
        await deposit(db, clientId, amount, restricted);
      } else {
        const specialistId = specialistsCycle[Math.floor(rand() * 2)]!;
        const payNow = rand() < 0.25 ? "100.00" : "0.00";
        await markAttended(
          db,
          await book(db, clientId, specialistId, serviceId),
          null,
          payNow,
          payNow === "0.00" ? null : "instapay",
        );
      }
      const entries = await db
        .select()
        .from(ledgerEntries)
        .where(eq(ledgerEntries.clientId, clientId));
      const ledgerSum = entries.reduce((sum, e) => sum + parseToPiasters(e.amount), 0);
      expect(await balanceOf(db, clientId)).toBe(ledgerSum);
    }
  }, 60_000);
});
