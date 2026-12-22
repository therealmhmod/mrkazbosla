import "server-only";

import { and, asc, eq, gte, inArray, lte, ne } from "drizzle-orm";

import { appointments, clients, services, specialists, type Db } from "@/db";

export const ACTIVE_STATUSES = ["scheduled", "attended", "no_show"] as const;

export type AppointmentWithNames = {
  appointment: typeof appointments.$inferSelect;
  clientName: string;
  clientPhone: string;
  specialistName: string;
  specialistColor: string;
  serviceName: string;
  servicePrice: string;
  serviceIsAssessment: boolean;
};

/** Appointments whose [startsAt, endsAt] intersects [from, to). */
export async function listAppointmentsInRange(
  db: Db,
  from: Date,
  to: Date,
  specialistIds?: string[],
): Promise<AppointmentWithNames[]> {
  const conditions = [lte(appointments.startsAt, to), gte(appointments.endsAt, from)];
  if (specialistIds && specialistIds.length) {
    conditions.push(inArray(appointments.specialistId, specialistIds));
  }
  const rows = await db
    .select({
      appointment: appointments,
      clientName: clients.fullName,
      clientPhone: clients.phone,
      specialistName: specialists.name,
      specialistColor: specialists.color,
      serviceName: services.name,
      servicePrice: services.price,
      serviceIsAssessment: services.isAssessment,
    })
    .from(appointments)
    .innerJoin(clients, eq(appointments.clientId, clients.id))
    .innerJoin(specialists, eq(appointments.specialistId, specialists.id))
    .innerJoin(services, eq(appointments.serviceId, services.id))
    .where(and(...conditions))
    .orderBy(asc(appointments.startsAt));
  return rows;
}

export async function getAppointmentWithNames(
  db: Db,
  id: string,
): Promise<AppointmentWithNames | null> {
  const [row] = await db
    .select({
      appointment: appointments,
      clientName: clients.fullName,
      clientPhone: clients.phone,
      specialistName: specialists.name,
      specialistColor: specialists.color,
      serviceName: services.name,
      servicePrice: services.price,
      serviceIsAssessment: services.isAssessment,
    })
    .from(appointments)
    .innerJoin(clients, eq(appointments.clientId, clients.id))
    .innerJoin(specialists, eq(appointments.specialistId, specialists.id))
    .innerJoin(services, eq(appointments.serviceId, services.id))
    .where(eq(appointments.id, id))
    .limit(1);
  return row ?? null;
}

/** Active appointments overlapping [start, end) for one specialist. */
export async function findSpecialistConflicts(
  db: Db,
  specialistId: string,
  start: Date,
  end: Date,
  excludeAppointmentId?: string,
) {
  const rows = await listAppointmentsInRange(db, start, end, [specialistId]);
  return rows.filter(
    (r) =>
      (ACTIVE_STATUSES as readonly string[]).includes(r.appointment.status) &&
      r.appointment.id !== excludeAppointmentId &&
      r.appointment.startsAt < end &&
      r.appointment.endsAt > start,
  );
}

/** Active appointments overlapping [start, end) for one client (warning only). */
export async function findClientConflicts(
  db: Db,
  clientId: string,
  start: Date,
  end: Date,
  excludeAppointmentId?: string,
) {
  const rows = await db
    .select({
      appointment: appointments,
      clientName: clients.fullName,
      clientPhone: clients.phone,
      specialistName: specialists.name,
      specialistColor: specialists.color,
      serviceName: services.name,
      servicePrice: services.price,
      serviceIsAssessment: services.isAssessment,
    })
    .from(appointments)
    .innerJoin(clients, eq(appointments.clientId, clients.id))
    .innerJoin(specialists, eq(appointments.specialistId, specialists.id))
    .innerJoin(services, eq(appointments.serviceId, services.id))
    .where(
      and(
        eq(appointments.clientId, clientId),
        lte(appointments.startsAt, end),
        gte(appointments.endsAt, start),
        ...(excludeAppointmentId ? [ne(appointments.id, excludeAppointmentId)] : []),
      ),
    )
    .orderBy(asc(appointments.startsAt));
  return rows.filter(
    (r) =>
      (ACTIVE_STATUSES as readonly string[]).includes(r.appointment.status) &&
      r.appointment.startsAt < end &&
      r.appointment.endsAt > start,
  );
}
