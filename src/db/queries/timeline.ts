import "server-only";

import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";

import {
  appointments,
  assessmentReports,
  clientRelations,
  clientSpecialistLinks,
  clients,
  followups,
  services,
  sessions,
  specialists,
  type Db,
} from "@/db";
import { parseOptionalDateRange } from "@/lib/dates";

export type TimelineEvent = {
  eventAt: Date;
  eventType: string;
  specialistId: string | null;
  label: string;
  amount: string | null;
};

export type TimelineFilterOptions = {
  from?: string | null;
  to?: string | null;
  types?: string[] | null;
};

/**
 * Unified events from the client_timeline_events view, oldest first.
 * Date bounds are optional and interpreted in Africa/Cairo (from 00:00:00.000,
 * to 23:59:59.999) converted to UTC. If from > to, returns [] without querying.
 */
export async function getClientTimeline(
  db: Db,
  clientId: string,
  options: TimelineFilterOptions = {},
): Promise<TimelineEvent[]> {
  const range = parseOptionalDateRange(options.from, options.to);
  if (range.invalidRange) return [];

  const conditions = [sql`client_id = ${clientId}::uuid`];
  if (range.fromUtc) {
    conditions.push(sql`event_at >= ${range.fromUtc.toISOString()}::timestamptz`);
  }
  if (range.toUtc) {
    conditions.push(sql`event_at <= ${range.toUtc.toISOString()}::timestamptz`);
  }
  const types = (options.types ?? []).filter(Boolean);
  if (types.length > 0) {
    const typeParams = sql.join(
      types.map((t) => sql`${t}`),
      sql`, `,
    );
    conditions.push(sql`event_type = ANY(ARRAY[${typeParams}]::text[])`);
  }

  const whereClause = sql.join(conditions, sql` AND `);
  const rows = await db.execute(sql`
    SELECT event_at, event_type, specialist_id, label, amount
    FROM client_timeline_events
    WHERE ${whereClause}
    ORDER BY event_at ASC
  `);
  return (rows as unknown as Array<{
    event_at: string | Date;
    event_type: string;
    specialist_id: string | null;
    label: string;
    amount: string | null;
  }>).map((r) => ({
    eventAt: new Date(r.event_at),
    eventType: r.event_type,
    specialistId: r.specialist_id,
    label: r.label,
    amount: r.amount,
  }));
}

export type ClientLinkRow = {
  link: typeof clientSpecialistLinks.$inferSelect;
  specialistName: string;
  specialistColor: string;
  specialty: string;
};

export async function getClientLinks(db: Db, clientId: string): Promise<ClientLinkRow[]> {
  return db
    .select({
      link: clientSpecialistLinks,
      specialistName: specialists.name,
      specialistColor: specialists.color,
      specialty: specialists.specialty,
    })
    .from(clientSpecialistLinks)
    .innerJoin(specialists, eq(clientSpecialistLinks.specialistId, specialists.id))
    .where(eq(clientSpecialistLinks.clientId, clientId))
    .orderBy(asc(clientSpecialistLinks.startedAt));
}

export async function getClientAppointments(db: Db, clientId: string, limit = 50) {
  return db
    .select({
      appointment: appointments,
      specialistName: specialists.name,
      serviceName: services.name,
    })
    .from(appointments)
    .innerJoin(specialists, eq(appointments.specialistId, specialists.id))
    .innerJoin(services, eq(appointments.serviceId, services.id))
    .where(eq(appointments.clientId, clientId))
    .orderBy(desc(appointments.startsAt))
    .limit(limit);
}

export type AssessmentWithContext = {
  report: typeof assessmentReports.$inferSelect;
  specialistName: string | null;
  attendedAt: Date;
};

export async function getClientAssessments(
  db: Db,
  clientId: string,
): Promise<AssessmentWithContext[]> {
  return db
    .select({
      report: assessmentReports,
      specialistName: specialists.name,
      attendedAt: sessions.attendedAt,
    })
    .from(assessmentReports)
    .innerJoin(sessions, eq(assessmentReports.sessionId, sessions.id))
    .leftJoin(specialists, eq(sessions.specialistId, specialists.id))
    .where(eq(assessmentReports.clientId, clientId))
    .orderBy(desc(sessions.attendedAt));
}

/** Attended sessions of a client that have no assessment report yet. */
export async function getAttendedSessionsWithoutReport(db: Db, clientId: string) {
  return db
    .select({
      session: sessions,
      serviceName: services.name,
      specialistName: specialists.name,
    })
    .from(sessions)
    .innerJoin(services, eq(sessions.serviceId, services.id))
    .leftJoin(specialists, eq(sessions.specialistId, specialists.id))
    .leftJoin(
      assessmentReports,
      eq(assessmentReports.sessionId, sessions.id),
    )
    .where(and(eq(sessions.clientId, clientId), isNull(assessmentReports.id)))
    .orderBy(desc(sessions.attendedAt))
    .limit(50);
}

export async function getClientFollowups(db: Db, clientId: string) {
  return db
    .select()
    .from(followups)
    .where(eq(followups.clientId, clientId))
    .orderBy(desc(followups.weekStart));
}

export async function getRelatedClients(db: Db, clientId: string) {
  return db
    .select({
      relationType: clientRelations.relationType,
      related: clients,
    })
    .from(clientRelations)
    .innerJoin(clients, eq(clientRelations.relatedClientId, clients.id))
    .where(eq(clientRelations.clientId, clientId));
}
