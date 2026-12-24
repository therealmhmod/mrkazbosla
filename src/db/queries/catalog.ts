import "server-only";

import { asc, eq } from "drizzle-orm";

import { services, specialistHours, specialistServices, specialists, type Db } from "@/db";
import { serviceViewCondition, specialistViewCondition } from "@/db/queries/lifecycle";
import { parseToPiasters } from "@/lib/money";
import type { LifecycleView } from "@/lib/validators/lifecycle";

export type ServiceRow = typeof services.$inferSelect;
export type SpecialistRow = typeof specialists.$inferSelect;

export async function listServices(
  db: Db,
  viewOrIncludeArchived: LifecycleView | boolean = "active",
): Promise<ServiceRow[]> {
  const view: LifecycleView =
    typeof viewOrIncludeArchived === "boolean"
      ? viewOrIncludeArchived
        ? "all"
        : "active"
      : viewOrIncludeArchived;
  return db
    .select()
    .from(services)
    .where(serviceViewCondition(view))
    .orderBy(asc(services.name));
}

export async function getServiceById(db: Db, id: string): Promise<ServiceRow | null> {
  const [row] = await db.select().from(services).where(eq(services.id, id)).limit(1);
  return row ?? null;
}

export async function listSpecialists(
  db: Db,
  viewOrIncludeArchived: LifecycleView | boolean = "active",
): Promise<SpecialistRow[]> {
  const view: LifecycleView =
    typeof viewOrIncludeArchived === "boolean"
      ? viewOrIncludeArchived
        ? "all"
        : "active"
      : viewOrIncludeArchived;
  return db
    .select()
    .from(specialists)
    .where(specialistViewCondition(view))
    .orderBy(asc(specialists.name));
}

export async function getSpecialistById(db: Db, id: string): Promise<SpecialistRow | null> {
  const [row] = await db.select().from(specialists).where(eq(specialists.id, id)).limit(1);
  return row ?? null;
}

export type SpecialistServiceMatrixRow = {
  service: ServiceRow;
  specialistShare: string | null;
  available: boolean;
};

/** Every non-archived service with this specialist's fixed share (null = not offered). */
export async function getSpecialistServiceMatrix(
  db: Db,
  specialistId: string,
): Promise<SpecialistServiceMatrixRow[]> {
  const allServices = await listServices(db);
  const shares = await db
    .select()
    .from(specialistServices)
    .where(eq(specialistServices.specialistId, specialistId));
  const byService = new Map(shares.map((s) => [s.serviceId, s.specialistShare]));
  return allServices.map((service) => ({
    service,
    specialistShare: byService.get(service.id) ?? null,
    available: byService.has(service.id),
  }));
}

export async function getSpecialistHours(db: Db, specialistId: string) {
  return db
    .select()
    .from(specialistHours)
    .where(eq(specialistHours.specialistId, specialistId))
    .orderBy(asc(specialistHours.dayOfWeek));
}

/** Fixed specialist share (piasters) for one pair, or null when not offered. */
export function sharePiasters(matrix: SpecialistServiceMatrixRow[], serviceId: string): number | null {
  const row = matrix.find((r) => r.service.id === serviceId && r.available);
  return row?.specialistShare ? parseToPiasters(row.specialistShare) : null;
}
