import "server-only";

import { and, count, desc, eq, gte, lte } from "drizzle-orm";

import { auditLog, type Db } from "@/db";

export type AuditListFilters = {
  action?: string;
  entity?: string;
  fromUtc?: Date | null;
  toUtc?: Date | null;
  page?: number;
  pageSize?: number;
};

export async function listAuditLog(db: Db, filters: AuditListFilters = {}) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 50));
  const conditions = [];
  if (filters.action) conditions.push(eq(auditLog.action, filters.action));
  if (filters.entity) conditions.push(eq(auditLog.entity, filters.entity));
  if (filters.fromUtc) conditions.push(gte(auditLog.createdAt, filters.fromUtc));
  if (filters.toUtc) conditions.push(lte(auditLog.createdAt, filters.toUtc));
  const where = conditions.length ? and(...conditions) : undefined;

  const [rows, totalRows] = await Promise.all([
    db
      .select()
      .from(auditLog)
      .where(where)
      .orderBy(desc(auditLog.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ value: count() }).from(auditLog).where(where),
  ]);
  return { rows, total: totalRows[0]?.value ?? 0, page, pageSize };
}

export async function listDistinctAuditActions(db: Db): Promise<string[]> {
  const rows = await db.selectDistinct({ action: auditLog.action }).from(auditLog);
  return rows.map((r) => r.action).sort();
}
