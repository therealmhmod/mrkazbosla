import "server-only";

import { and, eq, gt, isNotNull, isNull, ne, sql } from "drizzle-orm";

import {
  appointments,
  assessmentFiles,
  assessmentReports,
  clients,
  getRows,
  ledgerEntries,
  payments,
  services,
  sessions,
  specialistPayouts,
  specialists,
  type Db,
} from "@/db";
import { parseToPiasters, type Piasters } from "@/lib/money";
import type { LifecycleView } from "@/lib/validators/lifecycle";

export type LifecycleCounts = {
  active: number;
  archived: number;
  trash: number;
};

export function parseLifecycleView(raw: string | undefined): LifecycleView {
  if (raw === "archived" || raw === "trash" || raw === "all") return raw;
  return "active";
}

export async function getClientLifecycleCounts(db: Db): Promise<LifecycleCounts> {
  const res = await db.execute(sql`
    SELECT
      COUNT(*) FILTER (WHERE archived_at IS NULL AND deleted_at IS NULL AND anonymized_at IS NULL)::int AS active,
      COUNT(*) FILTER (WHERE archived_at IS NOT NULL AND deleted_at IS NULL AND anonymized_at IS NULL)::int AS archived,
      COUNT(*) FILTER (WHERE deleted_at IS NOT NULL AND anonymized_at IS NULL)::int AS trash
    FROM clients
  `);
  const row = getRows<{ active: number; archived: number; trash: number }>(res)[0];
  return {
    active: Number(row?.active ?? 0),
    archived: Number(row?.archived ?? 0),
    trash: Number(row?.trash ?? 0),
  };
}

export async function getSpecialistLifecycleCounts(db: Db): Promise<LifecycleCounts> {
  const res = await db.execute(sql`
    SELECT
      COUNT(*) FILTER (WHERE archived_at IS NULL AND deleted_at IS NULL)::int AS active,
      COUNT(*) FILTER (WHERE archived_at IS NOT NULL AND deleted_at IS NULL)::int AS archived,
      COUNT(*) FILTER (WHERE deleted_at IS NOT NULL)::int AS trash
    FROM specialists
  `);
  const row = getRows<{ active: number; archived: number; trash: number }>(res)[0];
  return {
    active: Number(row?.active ?? 0),
    archived: Number(row?.archived ?? 0),
    trash: Number(row?.trash ?? 0),
  };
}

export async function getServiceLifecycleCounts(db: Db): Promise<LifecycleCounts> {
  const res = await db.execute(sql`
    SELECT
      COUNT(*) FILTER (WHERE archived_at IS NULL AND deleted_at IS NULL)::int AS active,
      COUNT(*) FILTER (WHERE archived_at IS NOT NULL AND deleted_at IS NULL)::int AS archived,
      COUNT(*) FILTER (WHERE deleted_at IS NOT NULL)::int AS trash
    FROM services
  `);
  const row = getRows<{ active: number; archived: number; trash: number }>(res)[0];
  return {
    active: Number(row?.active ?? 0),
    archived: Number(row?.archived ?? 0),
    trash: Number(row?.trash ?? 0),
  };
}

export type ClientConsequences = {
  id: string;
  fullName: string;
  isArchived: boolean;
  isTrashed: boolean;
  isAnonymized: boolean;
  futureAppointments: number;
  totalAppointments: number;
  pastSessions: number;
  paymentsCount: number;
  ledgerCount: number;
  assessmentsCount: number;
  filesCount: number;
  balancePiasters: Piasters;
  hasHistory: boolean;
  restorePhoneConflict: { clientId: string; fullName: string } | null;
};

export async function getClientConsequences(
  db: Db,
  clientId: string,
): Promise<ClientConsequences | null> {
  const [client] = await db.select().from(clients).where(eq(clients.id, clientId)).limit(1);
  if (!client) return null;

  const now = new Date();
  const [
    futureAppts,
    totalAppts,
    sessionsRes,
    paymentsRes,
    ledgerRes,
    assessmentsRes,
    filesRes,
    balanceRes,
    conflictRes,
  ] = await Promise.all([
    db
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(appointments)
      .where(
        and(
          eq(appointments.clientId, clientId),
          eq(appointments.status, "scheduled"),
          gt(appointments.startsAt, now),
        ),
      ),
    db
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(appointments)
      .where(eq(appointments.clientId, clientId)),
    db
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(sessions)
      .where(eq(sessions.clientId, clientId)),
    db
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(payments)
      .where(eq(payments.clientId, clientId)),
    db
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.clientId, clientId)),
    db
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(assessmentReports)
      .where(eq(assessmentReports.clientId, clientId)),
    db
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(assessmentFiles)
      .innerJoin(assessmentReports, eq(assessmentFiles.reportId, assessmentReports.id))
      .where(eq(assessmentReports.clientId, clientId)),
    db.execute(sql`SELECT balance FROM client_balances WHERE client_id = ${clientId}::uuid`),
    client.phone
      ? db
          .select({ id: clients.id, fullName: clients.fullName })
          .from(clients)
          .where(
            and(
              ne(clients.id, clientId),
              eq(clients.phone, client.phone),
              isNull(clients.archivedAt),
              isNull(clients.deletedAt),
              isNull(clients.anonymizedAt),
            ),
          )
          .limit(1)
      : Promise.resolve([]),
  ]);

  const futureAppointments = Number(futureAppts[0]?.cnt ?? 0);
  const totalAppointments = Number(totalAppts[0]?.cnt ?? 0);
  const pastSessions = Number(sessionsRes[0]?.cnt ?? 0);
  const paymentsCount = Number(paymentsRes[0]?.cnt ?? 0);
  const ledgerCount = Number(ledgerRes[0]?.cnt ?? 0);
  const assessmentsCount = Number(assessmentsRes[0]?.cnt ?? 0);
  const filesCount = Number(filesRes[0]?.cnt ?? 0);
  const balRow = getRows<{ balance: unknown }>(balanceRes)[0];
  const balancePiasters = balRow ? parseToPiasters(String(balRow.balance)) : 0;

  const hasHistory =
    totalAppointments > 0 ||
    pastSessions > 0 ||
    paymentsCount > 0 ||
    ledgerCount > 0 ||
    assessmentsCount > 0;

  return {
    id: client.id,
    fullName: client.fullName,
    isArchived: client.archivedAt !== null,
    isTrashed: client.deletedAt !== null,
    isAnonymized: client.anonymizedAt !== null,
    futureAppointments,
    totalAppointments,
    pastSessions,
    paymentsCount,
    ledgerCount,
    assessmentsCount,
    filesCount,
    balancePiasters,
    hasHistory,
    restorePhoneConflict: conflictRes[0]
      ? { clientId: conflictRes[0].id, fullName: conflictRes[0].fullName }
      : null,
  };
}

export type SpecialistConsequences = {
  id: string;
  name: string;
  isArchived: boolean;
  isTrashed: boolean;
  futureAppointments: number;
  totalAppointments: number;
  pastSessions: number;
  payoutsCount: number;
  unpaidBalancePiasters: Piasters;
  hasHistory: boolean;
};

export async function getSpecialistConsequences(
  db: Db,
  specialistId: string,
): Promise<SpecialistConsequences | null> {
  const [sp] = await db
    .select()
    .from(specialists)
    .where(eq(specialists.id, specialistId))
    .limit(1);
  if (!sp) return null;

  const now = new Date();
  const [futureAppts, totalAppts, sessionsRes, payoutsRes, earnedRes, paidRes, restrictedRes] =
    await Promise.all([
      db
        .select({ cnt: sql<number>`COUNT(*)::int` })
        .from(appointments)
        .where(
          and(
            eq(appointments.specialistId, specialistId),
            eq(appointments.status, "scheduled"),
            gt(appointments.startsAt, now),
          ),
        ),
      db
        .select({ cnt: sql<number>`COUNT(*)::int` })
        .from(appointments)
        .where(eq(appointments.specialistId, specialistId)),
      db
        .select({ cnt: sql<number>`COUNT(*)::int` })
        .from(sessions)
        .where(eq(sessions.specialistId, specialistId)),
      db
        .select({ cnt: sql<number>`COUNT(*)::int` })
        .from(specialistPayouts)
        .where(eq(specialistPayouts.specialistId, specialistId)),
      db
        .select({
          total: sql<string>`COALESCE(SUM(${sessions.snapshotSpecialistShare}), 0)::text`,
        })
        .from(sessions)
        .where(and(eq(sessions.specialistId, specialistId), isNull(sessions.undoneAt))),
      db
        .select({
          total: sql<string>`COALESCE(SUM(${specialistPayouts.amount}), 0)::text`,
        })
        .from(specialistPayouts)
        .where(
          and(
            eq(specialistPayouts.specialistId, specialistId),
            isNull(specialistPayouts.voidedAt),
          ),
        ),
      db
        .select({ cnt: sql<number>`COUNT(*)::int` })
        .from(payments)
        .where(eq(payments.restrictedSpecialistId, specialistId)),
    ]);

  const futureAppointments = Number(futureAppts[0]?.cnt ?? 0);
  const totalAppointments = Number(totalAppts[0]?.cnt ?? 0);
  const pastSessions = Number(sessionsRes[0]?.cnt ?? 0);
  const payoutsCount = Number(payoutsRes[0]?.cnt ?? 0);
  const restrictedCount = Number(restrictedRes[0]?.cnt ?? 0);
  const earned = parseToPiasters(earnedRes[0]?.total ?? "0");
  const paid = parseToPiasters(paidRes[0]?.total ?? "0");

  return {
    id: sp.id,
    name: sp.name,
    isArchived: sp.archivedAt !== null,
    isTrashed: sp.deletedAt !== null,
    futureAppointments,
    totalAppointments,
    pastSessions,
    payoutsCount,
    unpaidBalancePiasters: earned - paid,
    hasHistory:
      totalAppointments > 0 || pastSessions > 0 || payoutsCount > 0 || restrictedCount > 0,
  };
}

export type ServiceConsequences = {
  id: string;
  name: string;
  isArchived: boolean;
  isTrashed: boolean;
  futureAppointments: number;
  totalAppointments: number;
  pastSessions: number;
  hasHistory: boolean;
};

export async function getServiceConsequences(
  db: Db,
  serviceId: string,
): Promise<ServiceConsequences | null> {
  const [svc] = await db.select().from(services).where(eq(services.id, serviceId)).limit(1);
  if (!svc) return null;

  const now = new Date();
  const [futureAppts, totalAppts, sessionsRes] = await Promise.all([
    db
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(appointments)
      .where(
        and(
          eq(appointments.serviceId, serviceId),
          eq(appointments.status, "scheduled"),
          gt(appointments.startsAt, now),
        ),
      ),
    db
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(appointments)
      .where(eq(appointments.serviceId, serviceId)),
    db
      .select({ cnt: sql<number>`COUNT(*)::int` })
      .from(sessions)
      .where(eq(sessions.serviceId, serviceId)),
  ]);

  const futureAppointments = Number(futureAppts[0]?.cnt ?? 0);
  const totalAppointments = Number(totalAppts[0]?.cnt ?? 0);
  const pastSessions = Number(sessionsRes[0]?.cnt ?? 0);

  return {
    id: svc.id,
    name: svc.name,
    isArchived: svc.archivedAt !== null,
    isTrashed: svc.deletedAt !== null,
    futureAppointments,
    totalAppointments,
    pastSessions,
    hasHistory: totalAppointments > 0 || pastSessions > 0,
  };
}

/** Shared SQL filter helpers for active / archived / trash / all views. */
export function clientViewCondition(view: LifecycleView) {
  switch (view) {
    case "archived":
      return and(
        isNotNull(clients.archivedAt),
        isNull(clients.deletedAt),
        isNull(clients.anonymizedAt),
      );
    case "trash":
      return and(isNotNull(clients.deletedAt), isNull(clients.anonymizedAt));
    case "all":
      return isNull(clients.anonymizedAt);
    case "active":
    default:
      return and(
        isNull(clients.archivedAt),
        isNull(clients.deletedAt),
        isNull(clients.anonymizedAt),
      );
  }
}

export function specialistViewCondition(view: LifecycleView) {
  switch (view) {
    case "archived":
      return and(isNotNull(specialists.archivedAt), isNull(specialists.deletedAt));
    case "trash":
      return isNotNull(specialists.deletedAt);
    case "all":
      return undefined;
    case "active":
    default:
      return and(isNull(specialists.archivedAt), isNull(specialists.deletedAt));
  }
}

export function serviceViewCondition(view: LifecycleView) {
  switch (view) {
    case "archived":
      return and(isNotNull(services.archivedAt), isNull(services.deletedAt));
    case "trash":
      return isNotNull(services.deletedAt);
    case "all":
      return undefined;
    case "active":
    default:
      return and(isNull(services.archivedAt), isNull(services.deletedAt));
  }
}
