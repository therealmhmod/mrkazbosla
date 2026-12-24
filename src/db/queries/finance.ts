import "server-only";

import { and, asc, eq, gte, isNull, lt, sql } from "drizzle-orm";

import {
  clients,
  getRows,
  payments,
  services,
  sessions,
  specialistPayouts,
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
  const [sessionRows, payoutsInRange, allTimeEarnedRow, allTimePaidRow] = await Promise.all([
    db
      .select({ session: sessions, clientName: clients.fullName, serviceName: services.name })
      .from(sessions)
      .innerJoin(clients, eq(sessions.clientId, clients.id))
      .innerJoin(services, eq(sessions.serviceId, services.id))
      .where(
        and(
          eq(sessions.specialistId, specialistId),
          isNull(sessions.undoneAt),
          gte(sessions.attendedAt, from),
          lt(sessions.attendedAt, toExclusive),
        ),
      )
      .orderBy(asc(sessions.attendedAt)),
    db
      .select()
      .from(specialistPayouts)
      .where(
        and(
          eq(specialistPayouts.specialistId, specialistId),
          gte(specialistPayouts.paidAt, from),
          lt(specialistPayouts.paidAt, toExclusive),
        ),
      )
      .orderBy(asc(specialistPayouts.paidAt)),
    db
      .select({ total: sql<string>`COALESCE(SUM(${sessions.snapshotSpecialistShare}), 0)::text` })
      .from(sessions)
      .where(and(eq(sessions.specialistId, specialistId), isNull(sessions.undoneAt))),
    db
      .select({ total: sql<string>`COALESCE(SUM(${specialistPayouts.amount}), 0)::text` })
      .from(specialistPayouts)
      .where(
        and(
          eq(specialistPayouts.specialistId, specialistId),
          isNull(specialistPayouts.voidedAt),
        ),
      ),
  ]);

  const earned = sessionRows.reduce(
    (sum, r) => sum + parseToPiasters(r.session.snapshotSpecialistShare),
    0,
  );
  const paidInRange = payoutsInRange
    .filter((p) => p.voidedAt === null)
    .reduce((sum, p) => sum + parseToPiasters(p.amount), 0);
  const earnedAllTime = parseToPiasters(allTimeEarnedRow[0]?.total ?? "0");
  const paidAllTime = parseToPiasters(allTimePaidRow[0]?.total ?? "0");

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
    .where(and(gte(payments.paidAt, from), lt(payments.paidAt, toExclusive)))
    .orderBy(asc(payments.paidAt));

  const byMethod = new Map<string, { amount: Piasters; count: number }>();
  let total = 0;
  let activeCount = 0;
  for (const r of rows) {
    if (r.payment.voidedAt !== null) continue;
    activeCount += 1;
    const amount = parseToPiasters(r.payment.amount);
    const signed = r.payment.kind === "refund" ? -amount : amount;
    total += signed;
    const entry = byMethod.get(r.payment.method) ?? { amount: 0, count: 0 };
    entry.amount += signed;
    entry.count += 1;
    byMethod.set(r.payment.method, entry);
  }

  return {
    total,
    count: activeCount,
    byMethod: [...byMethod.entries()].map(([method, v]) => ({ method, ...v })),
    payments: rows,
  };
}

export type AttendanceStatsRow = {
  attended: number;
  noShow: number;
  cancelled: number;
  total: number;
  attendanceRate: number;
};

export type AttendanceReport = {
  totals: AttendanceStatsRow;
  byDay: Array<AttendanceStatsRow & { day: string }>;
  bySpecialist: Array<AttendanceStatsRow & { specialistId: string; name: string; color: string }>;
  byClient: Array<AttendanceStatsRow & { clientId: string; fullName: string }>;
};

function computeRate(attended: number, total: number): number {
  return total > 0 ? Math.round((attended / total) * 100) : 0;
}

/**
 * Attendance report (PRD §5.5): by day (Africa/Cairo), by specialist, and by
 * client (top 50 in range), aggregated in SQL.
 */
export async function getAttendanceReport(
  db: Db,
  from: Date,
  toExclusive: Date,
): Promise<AttendanceReport> {
  const fromIso = from.toISOString();
  const toIso = toExclusive.toISOString();

  const [dayRows, specRows, clientRows] = await Promise.all([
    db.execute(sql`
      SELECT
        to_char(a.starts_at AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD') AS day,
        COUNT(*) FILTER (WHERE a.status = 'attended')::int AS attended,
        COUNT(*) FILTER (WHERE a.status = 'no_show')::int AS no_show,
        COUNT(*) FILTER (WHERE a.status = 'cancelled')::int AS cancelled
      FROM appointments a
      WHERE a.starts_at >= ${fromIso}::timestamptz
        AND a.starts_at < ${toIso}::timestamptz
        AND a.status IN ('attended', 'no_show', 'cancelled')
      GROUP BY 1
      ORDER BY 1 DESC
    `),
    db.execute(sql`
      SELECT
        sp.id AS specialist_id,
        sp.name,
        sp.color,
        COUNT(*) FILTER (WHERE a.status = 'attended')::int AS attended,
        COUNT(*) FILTER (WHERE a.status = 'no_show')::int AS no_show,
        COUNT(*) FILTER (WHERE a.status = 'cancelled')::int AS cancelled
      FROM appointments a
      JOIN specialists sp ON sp.id = a.specialist_id
      WHERE a.starts_at >= ${fromIso}::timestamptz
        AND a.starts_at < ${toIso}::timestamptz
        AND a.status IN ('attended', 'no_show', 'cancelled')
      GROUP BY sp.id, sp.name, sp.color
      ORDER BY COUNT(*) DESC, sp.name ASC
    `),
    db.execute(sql`
      SELECT
        c.id AS client_id,
        c.full_name,
        COUNT(*) FILTER (WHERE a.status = 'attended')::int AS attended,
        COUNT(*) FILTER (WHERE a.status = 'no_show')::int AS no_show,
        COUNT(*) FILTER (WHERE a.status = 'cancelled')::int AS cancelled
      FROM appointments a
      JOIN clients c ON c.id = a.client_id
      WHERE a.starts_at >= ${fromIso}::timestamptz
        AND a.starts_at < ${toIso}::timestamptz
        AND a.status IN ('attended', 'no_show', 'cancelled')
      GROUP BY c.id, c.full_name
      ORDER BY COUNT(*) DESC, c.full_name ASC
      LIMIT 50
    `),
  ]);

  const byDay = getRows<{ day: string; attended: number; no_show: number; cancelled: number }>(dayRows).map((r) => {
    const attended = Number(r.attended);
    const noShow = Number(r.no_show);
    const cancelled = Number(r.cancelled);
    const total = attended + noShow + cancelled;
    return { day: r.day, attended, noShow, cancelled, total, attendanceRate: computeRate(attended, total) };
  });

  const bySpecialist = getRows<{
      specialist_id: string;
      name: string;
      color: string;
      attended: number;
      no_show: number;
      cancelled: number;
    }>(specRows).map((r) => {
    const attended = Number(r.attended);
    const noShow = Number(r.no_show);
    const cancelled = Number(r.cancelled);
    const total = attended + noShow + cancelled;
    return {
      specialistId: r.specialist_id,
      name: r.name,
      color: r.color,
      attended,
      noShow,
      cancelled,
      total,
      attendanceRate: computeRate(attended, total),
    };
  });

  const byClient = getRows<{
      client_id: string;
      full_name: string;
      attended: number;
      no_show: number;
      cancelled: number;
    }>(clientRows).map((r) => {
    const attended = Number(r.attended);
    const noShow = Number(r.no_show);
    const cancelled = Number(r.cancelled);
    const total = attended + noShow + cancelled;
    return {
      clientId: r.client_id,
      fullName: r.full_name,
      attended,
      noShow,
      cancelled,
      total,
      attendanceRate: computeRate(attended, total),
    };
  });

  const attended = byDay.reduce((s, d) => s + d.attended, 0);
  const noShow = byDay.reduce((s, d) => s + d.noShow, 0);
  const cancelled = byDay.reduce((s, d) => s + d.cancelled, 0);
  const total = attended + noShow + cancelled;

  return {
    totals: { attended, noShow, cancelled, total, attendanceRate: computeRate(attended, total) },
    byDay,
    bySpecialist,
    byClient,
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
  const fromIso = from.toISOString();
  const toIso = toExclusive.toISOString();

  const [specRows, svcRows] = await Promise.all([
    db.execute(sql`
      SELECT
        sp.id AS specialist_id,
        sp.name,
        sp.color,
        COUNT(*)::int AS cnt,
        COALESCE(SUM(s.snapshot_final_price), 0)::text AS final_sum,
        COALESCE(SUM(s.snapshot_specialist_share), 0)::text AS spec_sum,
        COALESCE(SUM(s.snapshot_center_share), 0)::text AS center_sum
      FROM sessions s
      JOIN specialists sp ON sp.id = s.specialist_id
      WHERE s.undone_at IS NULL
        AND s.attended_at >= ${fromIso}::timestamptz
        AND s.attended_at < ${toIso}::timestamptz
      GROUP BY sp.id, sp.name, sp.color
      ORDER BY SUM(s.snapshot_final_price) DESC
    `),
    db.execute(sql`
      SELECT
        sv.id AS service_id,
        sv.name,
        COUNT(*)::int AS cnt,
        COALESCE(SUM(s.snapshot_final_price), 0)::text AS final_sum,
        COALESCE(SUM(s.snapshot_center_share), 0)::text AS center_sum
      FROM sessions s
      JOIN services sv ON sv.id = s.service_id
      WHERE s.undone_at IS NULL
        AND s.attended_at >= ${fromIso}::timestamptz
        AND s.attended_at < ${toIso}::timestamptz
      GROUP BY sv.id, sv.name
      ORDER BY SUM(s.snapshot_final_price) DESC
    `),
  ]);

  const bySpecialist = getRows<{
      specialist_id: string;
      name: string;
      color: string;
      cnt: number;
      final_sum: string;
      spec_sum: string;
      center_sum: string;
    }>(specRows).map((r) => ({
    specialistId: r.specialist_id,
    name: r.name,
    color: r.color,
    count: Number(r.cnt),
    final: parseToPiasters(r.final_sum),
    specialist: parseToPiasters(r.spec_sum),
    center: parseToPiasters(r.center_sum),
  }));

  const byService = getRows<{
      service_id: string;
      name: string;
      cnt: number;
      final_sum: string;
      center_sum: string;
    }>(svcRows).map((r) => ({
    serviceId: r.service_id,
    name: r.name,
    count: Number(r.cnt),
    final: parseToPiasters(r.final_sum),
    center: parseToPiasters(r.center_sum),
  }));

  return {
    totalFinal: bySpecialist.reduce((s, r) => s + r.final, 0),
    totalCenter: bySpecialist.reduce((s, r) => s + r.center, 0),
    totalSpecialist: bySpecialist.reduce((s, r) => s + r.specialist, 0),
    bySpecialist,
    byService,
  };
}

export type ClientBalanceRow = {
  clientId: string;
  fullName: string;
  phone: string;
  balance: Piasters;
  isArchived: boolean;
  lastSpecialistName: string | null;
  lastVisit: Date | null;
};

export async function getClientsByBalance(db: Db, owing: boolean): Promise<ClientBalanceRow[]> {
  const rows = await db.execute(
    sql`
      SELECT cb.client_id, c.full_name, c.phone, c.archived_at, cb.balance
      FROM client_balances cb
      JOIN clients c ON c.id = cb.client_id
      WHERE c.deleted_at IS NULL AND c.anonymized_at IS NULL AND cb.balance ${owing ? sql`< 0` : sql`> 0`}
      ORDER BY cb.balance ${owing ? sql`ASC` : sql`DESC`}
    `,
  );
  const mapped = getRows<{
    client_id: string;
    full_name: string;
    phone: string;
    archived_at: string | Date | null;
    balance: unknown;
  }>(rows).map((r) => ({
    clientId: r.client_id,
    fullName: r.full_name,
    phone: r.phone,
    balance: parseToPiasters(String(r.balance)),
    isArchived: r.archived_at !== null,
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
      getRows<{ client_id: string; attended_at: string | Date; specialist_name: string | null }>(latest).map(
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
