import "server-only";

import { and, asc, eq, gte, inArray, lte, ne } from "drizzle-orm";

import { appointments, clients, services, specialistServices, specialists, type Db } from "@/db";
import { getClientBalanceInfo } from "@/db/queries/billing";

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

/** All specialist-service offerings grouped by specialistId for booking drawers. */
export async function getOfferedServicesBySpecialist(db: Db) {
  const rows = await db
    .select({
      specialistId: specialistServices.specialistId,
      serviceId: services.id,
      name: services.name,
      price: services.price,
      durationMinutes: services.durationMinutes,
      specialistShare: specialistServices.specialistShare,
    })
    .from(specialistServices)
    .innerJoin(services, eq(specialistServices.serviceId, services.id));

  const map: Record<
    string,
    Array<{
      serviceId: string;
      name: string;
      price: string;
      durationMinutes: number;
      specialistShare: string;
    }>
  > = {};
  for (const row of rows) {
    const list = map[row.specialistId] ?? [];
    list.push({
      serviceId: row.serviceId,
      name: row.name,
      price: row.price,
      durationMinutes: row.durationMinutes,
      specialistShare: row.specialistShare,
    });
    map[row.specialistId] = list;
  }
  return map;
}

/** Discount, specialist share, and current balance for the appointment details panel. */
export async function getAppointmentPanelExtras(
  db: Db,
  clientId: string,
  specialistId: string,
  serviceId: string,
) {
  const [clientRow, shareRow, balanceInfo] = await Promise.all([
    db
      .select({ defaultDiscount: clients.defaultDiscount })
      .from(clients)
      .where(eq(clients.id, clientId))
      .limit(1),
    db
      .select({ share: specialistServices.specialistShare })
      .from(specialistServices)
      .where(
        and(
          eq(specialistServices.specialistId, specialistId),
          eq(specialistServices.serviceId, serviceId),
        ),
      )
      .limit(1),
    getClientBalanceInfo(db, clientId),
  ]);
  return {
    defaultDiscountDecimal: clientRow[0]?.defaultDiscount ?? "0",
    specialistShareDecimal: shareRow[0]?.share ?? "0",
    balancePiasters: balanceInfo.balance,
  };
}
