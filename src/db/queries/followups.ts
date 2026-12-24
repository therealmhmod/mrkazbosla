import "server-only";

import { and, asc, eq, isNull } from "drizzle-orm";

import { clients, followups, sessions, specialists, type Db } from "@/db";

export type FollowupWithContext = {
  followup: typeof followups.$inferSelect;
  clientName: string;
  clientPhone: string;
  caseSummary: string;
  specialistName: string | null;
  lastSessionAt: Date | null;
};

export async function listFollowupsForWeek(
  db: Db,
  weekStart: string,
  filters: { status?: string; specialistId?: string } = {},
): Promise<FollowupWithContext[]> {
  const conditions = [
    eq(followups.weekStart, weekStart),
    isNull(clients.archivedAt),
    isNull(clients.deletedAt),
    isNull(clients.anonymizedAt),
  ];
  if (filters.status) conditions.push(eq(followups.status, filters.status));
  if (filters.specialistId) {
    conditions.push(eq(sessions.specialistId, filters.specialistId));
  }
  return db
    .select({
      followup: followups,
      clientName: clients.fullName,
      clientPhone: clients.phone,
      caseSummary: clients.caseSummary,
      specialistName: specialists.name,
      lastSessionAt: sessions.attendedAt,
    })
    .from(followups)
    .innerJoin(clients, eq(followups.clientId, clients.id))
    .leftJoin(sessions, eq(followups.sourceSessionId, sessions.id))
    .leftJoin(specialists, eq(sessions.specialistId, specialists.id))
    .where(and(...conditions))
    .orderBy(asc(followups.dueDate), asc(clients.fullName));
}

export async function countFollowupsForWeek(
  db: Db,
  weekStart: string,
): Promise<{ total: number; done: number }> {
  const rows = await db
    .select({ status: followups.status })
    .from(followups)
    .innerJoin(clients, eq(followups.clientId, clients.id))
    .where(
      and(
        eq(followups.weekStart, weekStart),
        isNull(clients.archivedAt),
        isNull(clients.deletedAt),
        isNull(clients.anonymizedAt),
      ),
    );
  return {
    total: rows.length,
    done: rows.filter((r) => r.status === "done").length,
  };
}
