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

export type TimelineEvent = {
  eventAt: Date;
  eventType: string;
  specialistId: string | null;
  label: string;
  amount: string | null;
};

/** Unified events from the client_timeline_events view, oldest first. */
export async function getClientTimeline(db: Db, clientId: string): Promise<TimelineEvent[]> {
  const rows = await db.execute(sql`
    SELECT event_at, event_type, specialist_id, label, amount
    FROM client_timeline_events
    WHERE client_id = ${clientId}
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
