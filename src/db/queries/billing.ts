import "server-only";

import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { appointments, getRows, ledgerEntries, payments, sessions, type Db } from "@/db";
import { parseToPiasters, type Piasters } from "@/lib/money";

export type ClientBalanceInfo = {
  balance: Piasters;
  generalPool: Piasters;
  restrictedPools: Array<{ specialistId: string; amount: Piasters }>;
};

function toPiasters(value: string | number): Piasters {
  return parseToPiasters(String(value));
}

/** Balance + fund pools from the views (fund pools partition the balance). */
export async function getClientBalanceInfo(db: Db, clientId: string): Promise<ClientBalanceInfo> {
  const [balanceRes, fundRes] = await Promise.all([
    db.execute(sql`SELECT balance FROM client_balances WHERE client_id = ${clientId}`),
    db.execute(
      sql`SELECT fund_specialist_id, fund_balance FROM client_fund_balances WHERE client_id = ${clientId}`,
    ),
  ]);
  const balanceRows = getRows<{ balance: unknown }>(balanceRes);
  const balance = balanceRows.length ? toPiasters(String(balanceRows[0]!.balance)) : 0;

  const fundRows = getRows<{ fund_specialist_id: string | null; fund_balance: unknown }>(fundRes);
  let generalPool = 0;
  const restrictedPools: ClientBalanceInfo["restrictedPools"] = [];
  for (const row of fundRows) {
    const amount = toPiasters(String(row.fund_balance));
    if (row.fund_specialist_id === null) generalPool = amount;
    else restrictedPools.push({ specialistId: row.fund_specialist_id, amount });
  }
  return { balance, generalPool, restrictedPools };
}

export async function getBalancesByClient(
  db: Db,
  clientIds: string[],
): Promise<Map<string, Piasters>> {
  const map = new Map<string, Piasters>();
  if (!clientIds.length) return map;
  const literal = `{${clientIds.join(",")}}`;
  const res = await db.execute(
    sql`SELECT client_id, balance FROM client_balances WHERE client_id = ANY(${literal}::uuid[])`,
  );
  for (const row of getRows<{ client_id: string; balance: unknown }>(res)) {
    map.set(row.client_id, toPiasters(String(row.balance)));
  }
  return map;
}

export type LedgerRowWithBalance = {
  entry: typeof ledgerEntries.$inferSelect;
  runningBalance: Piasters;
};

/** Ledger entries newest first, each with the running balance after it. */
export async function listLedgerWithRunningBalance(
  db: Db,
  clientId: string,
  limit = 100,
): Promise<LedgerRowWithBalance[]> {
  const running = db
    .select({
      id: ledgerEntries.id,
      running: sql<string>`SUM(${ledgerEntries.amount}) OVER (ORDER BY ${ledgerEntries.seq})`.as("running"),
    })
    .from(ledgerEntries)
    .where(eq(ledgerEntries.clientId, clientId))
    .as("running_balances");

  const rows = await db
    .select({ entry: ledgerEntries, runningBalance: running.running })
    .from(ledgerEntries)
    .innerJoin(running, eq(ledgerEntries.id, running.id))
    .where(eq(ledgerEntries.clientId, clientId))
    .orderBy(desc(ledgerEntries.seq))
    .limit(limit);

  return rows.map((r) => ({ entry: r.entry, runningBalance: toPiasters(String(r.runningBalance)) }));
}

export async function listPayments(db: Db, clientId: string, limit = 50) {
  return db
    .select()
    .from(payments)
    .where(eq(payments.clientId, clientId))
    .orderBy(desc(payments.paidAt), desc(payments.createdAt))
    .limit(limit);
}

export async function getActiveSessionForAppointment(db: Db, appointmentId: string) {
  const [row] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.appointmentId, appointmentId))
    .orderBy(desc(sessions.createdAt))
    .limit(1);
  return row ?? null;
}

/** Most recent attended session's final price (for remaining-sessions estimate). */
export async function getLastFinalPrice(db: Db, clientId: string): Promise<Piasters | null> {
  const [row] = await db
    .select({ finalPrice: sessions.snapshotFinalPrice })
    .from(sessions)
    .where(eq(sessions.clientId, clientId))
    .orderBy(desc(sessions.attendedAt))
    .limit(1);
  return row ? toPiasters(row.finalPrice) : null;
}

/** Latest attended session/start per client (for list "last visit"). */
export async function getLastVisitByClient(
  db: Db,
  clientIds: string[],
): Promise<Map<string, Date>> {
  const map = new Map<string, Date>();
  if (!clientIds.length) return map;
  const rows = await db
    .selectDistinctOn([appointments.clientId], {
      clientId: appointments.clientId,
      startsAt: appointments.startsAt,
    })
    .from(appointments)
    .where(
      and(
        eq(appointments.status, "attended"),
        inArray(appointments.clientId, clientIds),
      ),
    )
    .orderBy(appointments.clientId, desc(appointments.startsAt));
  for (const row of rows) {
    map.set(row.clientId, row.startsAt);
  }
  return map;
}
