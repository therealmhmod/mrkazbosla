import "server-only";

import { and, asc, eq, gte, isNull, lte, sql } from "drizzle-orm";

import {
  clients,
  payments,
  services,
  sessions,
  specialistPayouts,
  specialists,
  type Db,
} from "@/db";
import { parseToPiasters, type Piasters } from "@/lib/money";

export type StatementSession = {
  session: typeof sessions.$inferSelect;
  clientName: string;
  serviceName: string;
};

export async function getSpecialistStatement(
  db: Db,
  specialistId: string,
  from: Date,
  toExclusive: Date,
) {
  const sessionRows = await db
    .select({ session: sessions, clientName: clients.fullName, serviceName: services.name })
    .from(sessions)
    .innerJoin(clients, eq(sessions.clientId, clients.id))
    .innerJoin(services, eq(sessions.serviceId, services.id))
    .where(
      and(
        eq(sessions.specialistId, specialistId),
        isNull(sessions.undoneAt),
        gte(sessions.attendedAt, from),
        lte(sessions.attendedAt, toExclusive),
      ),
    )
    .orderBy(asc(sessions.attendedAt));

  const payoutsInRange = await db
    .select()
    .from(specialistPayouts)
    .where(
      and(
        eq(specialistPayouts.specialistId, specialistId),
        gte(specialistPayouts.paidAt, from),
        lte(specialistPayouts.paidAt, toExclusive),
      ),
    )
    .orderBy(asc(specialistPayouts.paidAt));

  const allPayouts = await db
    .select()
    .from(specialistPayouts)
    .where(eq(specialistPayouts.specialistId, specialistId));

  const earned = sessionRows.reduce(
    (sum, r) => sum + parseToPiasters(r.session.snapshotSpecialistShare),
    0,
  );
  const paidInRange = payoutsInRange.reduce(
    (sum, p) => sum + parseToPiasters(p.amount),
    0,
  );
  const paidAllTime = allPayouts.reduce((sum, p) => sum + parseToPiasters(p.amount), 0);

  // All-time earned for the true remaining-owed figure.
  const allSessions = await db
    .select({ share: sessions.snapshotSpecialistShare })
    .from(sessions)
    .where(
      and(eq(sessions.specialistId, specialistId), isNull(sessions.undoneAt)),
    );
  const earnedAllTime = allSessions.reduce((sum, s) => sum + parseToPiasters(s.share), 0);

  return {
    sessions: sessionRows,
    payoutsInRange,
    earned,
    paidInRange,
    remainingInRange: earned - paidInRange,
    paidAllTime,
    remainingAllTime: earnedAllTime - paidAllTime,
  };
}

export type DailyCashDay = {
  total: Piasters;
  count: number;
  byMethod: Array<{ method: string; amount: Piasters; count: number }>;
  payments: Array<{
    payment: typeof payments.$inferSelect;
    clientName: string;
  }>;
};

export async function getDailyCash(db: Db, from: Date, toExclusive: Date): Promise<DailyCashDay> {
  const rows = await db
    .select({ payment: payments, clientName: clients.fullName })
    .from(payments)
    .innerJoin(clients, eq(payments.clientId, clients.id))
    .where(and(gte(payments.paidAt, from), lte(payments.paidAt, toExclusive)))
    .orderBy(asc(payments.paidAt));

  const byMethod = new Map<string, { amount: Piasters; count: number }>();
  let total = 0;
  for (const r of rows) {
    const amount = parseToPiasters(r.payment.amount);
    total += amount;
    const entry = byMethod.get(r.payment.method) ?? { amount: 0, count: 0 };
    entry.amount += r.payment.kind === "refund" ? -amount : amount;
    entry.count += 1;
    byMethod.set(r.payment.method, entry);
  }
  // Total cash movement nets refunds out, same as the per-method figures.
  const refunds = rows
    .filter((r) => r.payment.kind === "refund")
    .reduce((sum, r) => sum + parseToPiasters(r.payment.amount), 0);

  return {
    total: total - refunds,
    count: rows.length,
    byMethod: [...byMethod.entries()].map(([method, v]) => ({ method, ...v })),
    payments: rows,
  };
}

export type RevenueReport = {
  totalFinal: Piasters;
  totalCenter: Piasters;
  totalSpecialist: Piasters;
  bySpecialist: Array<{
    specialistId: string;
    name: string;
    color: string;
    count: number;
    final: Piasters;
    specialist: Piasters;
    center: Piasters;
  }>;
  byService: Array<{
    serviceId: string;
    name: string;
    count: number;
    final: Piasters;
    center: Piasters;
  }>;
};

export async function getRevenueReport(db: Db, from: Date, toExclusive: Date): Promise<RevenueReport> {
  const rows = await db
    .select({ session: sessions, specialistName: specialists.name, specialistColor: specialists.color, serviceName: services.name })
    .from(sessions)
    .innerJoin(specialists, eq(sessions.specialistId, specialists.id))
    .innerJoin(services, eq(sessions.serviceId, services.id))
    .where(
      and(
        isNull(sessions.undoneAt),
        gte(sessions.attendedAt, from),
        lte(sessions.attendedAt, toExclusive),
      ),
    );

  let totalFinal = 0;
  let totalCenter = 0;
  let totalSpecialist = 0;
  const bySpec = new Map<string, RevenueReport["bySpecialist"][number]>();
  const bySvc = new Map<string, RevenueReport["byService"][number]>();

  for (const r of rows) {
    const final = parseToPiasters(r.session.snapshotFinalPrice);
    const share = parseToPiasters(r.session.snapshotSpecialistShare);
    const center = parseToPiasters(r.session.snapshotCenterShare);
    totalFinal += final;
    totalCenter += center;
    totalSpecialist += share;

    const spec = bySpec.get(r.session.specialistId) ?? {
      specialistId: r.session.specialistId,
      name: r.specialistName,
      color: r.specialistColor,
      count: 0,
      final: 0,
      specialist: 0,
      center: 0,
    };
    spec.count += 1;
    spec.final += final;
    spec.specialist += share;
    spec.center += center;
    bySpec.set(r.session.specialistId, spec);

    const svc = bySvc.get(r.session.serviceId) ?? {
      serviceId: r.session.serviceId,
      name: r.serviceName,
      count: 0,
      final: 0,
      center: 0,
    };
    svc.count += 1;
    svc.final += final;
    svc.center += center;
    bySvc.set(r.session.serviceId, svc);
  }

  return {
    totalFinal,
    totalCenter,
    totalSpecialist,
    bySpecialist: [...bySpec.values()].sort((a, b) => b.final - a.final),
    byService: [...bySvc.values()].sort((a, b) => b.final - a.final),
  };
}

export type ClientBalanceRow = {
  clientId: string;
  fullName: string;
  phone: string;
  balance: Piasters;
  lastSpecialistName: string | null;
  lastVisit: Date | null;
};

export async function getClientsByBalance(db: Db, owing: boolean): Promise<ClientBalanceRow[]> {
  const rows = await db.execute(
    sql`
      SELECT cb.client_id, c.full_name, c.phone, cb.balance
      FROM client_balances cb
      JOIN clients c ON c.id = cb.client_id
      WHERE c.archived_at IS NULL AND cb.balance ${owing ? sql`< 0` : sql`> 0`}
      ORDER BY cb.balance ${owing ? sql`ASC` : sql`DESC`}
    `,
  );
  const mapped = (rows as unknown as Array<{
    client_id: string;
    full_name: string;
    phone: string;
    balance: unknown;
  }>).map((r) => ({
    clientId: r.client_id,
    fullName: r.full_name,
    phone: r.phone,
    balance: parseToPiasters(String(r.balance)),
    lastSpecialistName: null as string | null,
    lastVisit: null as Date | null,
  }));

  // Latest session specialist + date per client (single query, then map).
  if (mapped.length) {
    const ids = mapped.map((m) => m.clientId);
    const latest = await db.execute(sql`
      SELECT DISTINCT ON (s.client_id) s.client_id, s.attended_at, sp.name AS specialist_name
      FROM sessions s
      LEFT JOIN specialists sp ON sp.id = s.specialist_id
      WHERE s.undone_at IS NULL AND s.client_id = ANY(${`{${ids.join(",")}}`}::uuid[])
      ORDER BY s.client_id, s.attended_at DESC
    `);
    const byClient = new Map(
      (latest as unknown as Array<{ client_id: string; attended_at: string | Date; specialist_name: string | null }>).map(
        (r) => [r.client_id, r],
      ),
    );
    for (const row of mapped) {
      const hit = byClient.get(row.clientId);
      if (hit) {
        row.lastSpecialistName = hit.specialist_name;
        row.lastVisit = new Date(hit.attended_at);
      }
    }
  }
  return mapped;
}
