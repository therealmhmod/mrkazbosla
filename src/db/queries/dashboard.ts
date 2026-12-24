import "server-only";

import { and, asc, eq, gte, lt, sql } from "drizzle-orm";

import {
  appointments,
  clients,
  getRows,
  services,
  specialistServices,
  specialists,
  type Db,
} from "@/db";
import { parseToPiasters, type Piasters } from "@/lib/money";

export type TodayAppointment = {
  appointment: typeof appointments.$inferSelect;
  clientName: string;
  specialistName: string;
  serviceName: string;
  serviceIsAssessment: boolean;
  servicePrice: string;
  clientDefaultDiscount: string;
  specialistShare: string;
  balance: Piasters;
};

export async function getTodayAppointments(
  db: Db,
  from: Date,
  toExclusive: Date,
): Promise<TodayAppointment[]> {
  const rows = await db
    .select({
      appointment: appointments,
      clientName: clients.fullName,
      specialistName: specialists.name,
      serviceName: services.name,
      serviceIsAssessment: services.isAssessment,
      servicePrice: services.price,
      clientDefaultDiscount: clients.defaultDiscount,
    })
    .from(appointments)
    .innerJoin(clients, eq(appointments.clientId, clients.id))
    .innerJoin(specialists, eq(appointments.specialistId, specialists.id))
    .innerJoin(services, eq(appointments.serviceId, services.id))
    .where(and(gte(appointments.startsAt, from), lt(appointments.startsAt, toExclusive)))
    .orderBy(asc(appointments.startsAt));

  if (!rows.length) return [];

  const clientIds = [...new Set(rows.map((r) => r.appointment.clientId))];
  const [shares, balanceRows] = await Promise.all([
    db
      .select({
        specialistId: specialistServices.specialistId,
        serviceId: specialistServices.serviceId,
        share: specialistServices.specialistShare,
      })
      .from(specialistServices),
    db.execute(
      sql`SELECT client_id, balance FROM client_balances WHERE client_id = ANY(${`{${clientIds.join(",")}}`}::uuid[])`,
    ),
  ]);
  const shareMap = new Map(
    shares.map((s) => [`${s.specialistId}|${s.serviceId}`, s.share]),
  );
  const balanceMap = new Map(
    getRows<{ client_id: string; balance: unknown }>(balanceRows).map((r) => [
      r.client_id,
      parseToPiasters(String(r.balance)),
    ]),
  );

  return rows.map((r) => ({
    appointment: r.appointment,
    clientName: r.clientName,
    specialistName: r.specialistName,
    serviceName: r.serviceName,
    serviceIsAssessment: r.serviceIsAssessment,
    servicePrice: r.servicePrice,
    clientDefaultDiscount: r.clientDefaultDiscount,
    specialistShare:
      shareMap.get(`${r.appointment.specialistId}|${r.appointment.serviceId}`) ?? "0",
    balance: balanceMap.get(r.appointment.clientId) ?? 0,
  }));
}

export type LowBalanceClient = {
  clientId: string;
  fullName: string;
  balance: Piasters;
};

/** Clients with 0 <= balance <= threshold (low-balance watchlist). */
export async function getLowBalanceClients(
  db: Db,
  thresholdPiasters: Piasters,
  limit = 5,
): Promise<LowBalanceClient[]> {
  const rows = await db.execute(sql`
    SELECT cb.client_id, c.full_name, cb.balance
    FROM client_balances cb
    JOIN clients c ON c.id = cb.client_id
    WHERE c.archived_at IS NULL AND c.deleted_at IS NULL AND c.anonymized_at IS NULL AND cb.balance >= 0 AND cb.balance <= ${thresholdPiasters / 100}
    ORDER BY cb.balance ASC
    LIMIT ${limit}
  `);
  return getRows<{ client_id: string; full_name: string; balance: unknown }>(rows).map(
    (r) => ({
      clientId: r.client_id,
      fullName: r.full_name,
      balance: parseToPiasters(String(r.balance)),
    }),
  );
}
