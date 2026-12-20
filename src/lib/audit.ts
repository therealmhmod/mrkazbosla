import "server-only";

import { auditLog, type Db } from "@/db";
import type { StaffUser } from "@/lib/auth/server";

/**
 * Every mutation writes one audit_log row. Summaries carry ids, amounts and
 * statuses only — never client names, phones, notes, or tokens.
 */
export async function writeAudit(
  db: Db,
  user: StaffUser | { id: string; email?: string; name?: string | null } | null,
  entry: {
    action: string;
    entity: string;
    entityId?: string | null;
    summary?: Record<string, unknown>;
  },
): Promise<void> {
  await db.insert(auditLog).values({
    actorId: user?.id ?? null,
    actorLabel: user?.name ?? user?.email ?? null,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId ?? null,
    summary: entry.summary ?? {},
  });
}
