import "server-only";

import { and, count, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";

import { clientSpecialistLinks, clients, specialists, type Db } from "@/db";
import { clientViewCondition } from "@/db/queries/lifecycle";
import { normalizeArabic } from "@/lib/arabic";
import type { LifecycleView } from "@/lib/validators/lifecycle";

export type ClientRow = typeof clients.$inferSelect;

export type ClientListFilters = {
  query?: string;
  status?: string;
  specialistId?: string;
  owingOnly?: boolean;
  includeArchived?: boolean;
  view?: LifecycleView;
  page?: number;
  pageSize?: number;
};

export async function listClients(db: Db, filters: ClientListFilters = {}) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 20));

  const conditions = [];
  const effectiveView: LifecycleView =
    filters.view ?? (filters.includeArchived ? "all" : "active");
  const viewCond = clientViewCondition(effectiveView);
  if (viewCond) conditions.push(viewCond);
  if (filters.owingOnly) {
    conditions.push(
      sql`${clients.id} IN (SELECT client_id FROM client_balances WHERE balance < 0)`,
    );
  }
  if (filters.status) conditions.push(eq(clients.status, filters.status));
  const q = filters.query?.trim();
  if (q) {
    const norm = normalizeArabic(q);
    const likeNorm = `%${norm}%`;
    conditions.push(
      or(
        sql`clients.full_name_normalized ILIKE ${likeNorm}`,
        ilike(clients.phone, likeNorm),
      ),
    );
  }
  if (filters.specialistId) {
    const linked = db
      .select({ clientId: clientSpecialistLinks.clientId })
      .from(clientSpecialistLinks)
      .where(eq(clientSpecialistLinks.specialistId, filters.specialistId));
    conditions.push(inArray(clients.id, linked));
  }

  const where = conditions.length ? and(...conditions) : undefined;
  const [rows, totalRows] = await Promise.all([
    db
      .select()
      .from(clients)
      .where(where)
      .orderBy(desc(clients.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ value: count() }).from(clients).where(where),
  ]);

  return { rows, total: totalRows[0]?.value ?? 0, page, pageSize };
}

export async function getClientById(db: Db, id: string): Promise<ClientRow | null> {
  const [row] = await db.select().from(clients).where(eq(clients.id, id)).limit(1);
  return row ?? null;
}

/** Ongoing (not explicitly ended) specialists for a client, for list/profile display. */
export async function getOngoingSpecialists(db: Db, clientId: string) {
  return db
    .select({ specialist: specialists })
    .from(clientSpecialistLinks)
    .innerJoin(specialists, eq(clientSpecialistLinks.specialistId, specialists.id))
    .where(
      and(
        eq(clientSpecialistLinks.clientId, clientId),
        isNull(clientSpecialistLinks.endedAt),
      ),
    );
}

/** Map of clientId -> ongoing specialist rows for list pages. */
export async function getOngoingSpecialistsByClient(db: Db, clientIds: string[]) {
  if (!clientIds.length) return new Map<string, Array<typeof specialists.$inferSelect>>();
  const rows = await db
    .select({ clientId: clientSpecialistLinks.clientId, specialist: specialists })
    .from(clientSpecialistLinks)
    .innerJoin(specialists, eq(clientSpecialistLinks.specialistId, specialists.id))
    .where(
      and(
        inArray(clientSpecialistLinks.clientId, clientIds),
        isNull(clientSpecialistLinks.endedAt),
      ),
    );
  const map = new Map<string, Array<typeof specialists.$inferSelect>>();
  for (const row of rows) {
    const list = map.get(row.clientId) ?? [];
    list.push(row.specialist);
    map.set(row.clientId, list);
  }
  return map;
}

export async function searchClientsByNameOrPhone(
  db: Db,
  query: string,
  limit = 10,
  options: { includeArchived?: boolean } = {},
) {
  const q = query.trim();
  if (!q) return [];
  const norm = normalizeArabic(q);
  const like = `%${norm}%`;
  const lifecycleConditions = [isNull(clients.deletedAt), isNull(clients.anonymizedAt)];
  if (!options.includeArchived) {
    lifecycleConditions.push(isNull(clients.archivedAt));
  }
  return db
    .select()
    .from(clients)
    .where(
      and(
        ...lifecycleConditions,
        or(sql`clients.full_name_normalized ILIKE ${like}`, ilike(clients.phone, like)),
      ),
    )
    .orderBy(clients.fullName)
    .limit(limit);
}
