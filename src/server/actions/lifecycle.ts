"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import {
  assessmentFiles,
  assessmentReports,
  clients,
  followups,
  getRows,
  services,
  specialists,
  type Db,
} from "@/db";
import {
  getClientConsequences,
  getServiceConsequences,
  getSpecialistConsequences,
  type ClientConsequences,
  type ServiceConsequences,
  type SpecialistConsequences,
} from "@/db/queries/lifecycle";
import { writeAudit } from "@/lib/audit";
import { ar } from "@/lib/i18n/ar";
import { ActionError, withStaffAction, type ActionResult } from "@/lib/server-action";
import {
  archiveClientSchema,
  archiveServiceSchema,
  archiveSpecialistSchema,
  bulkLifecycleSchema,
  deleteAppointmentSchema,
  deleteSimpleEntitySchema,
  entityPreviewSchema,
  purgeClientSchema,
  purgeServiceSchema,
  purgeSpecialistSchema,
  restoreEntitySchema,
  trashClientSchema,
  trashServiceSchema,
  trashSpecialistSchema,
  voidPaymentSchema,
  voidPayoutSchema,
} from "@/lib/validators/lifecycle";

function extractPgMessage(error: unknown): string {
  let current: unknown = error;
  for (let i = 0; i < 6 && current; i += 1) {
    const msg = (current as { message?: unknown }).message;
    if (typeof msg === "string" && !msg.startsWith("Failed query:")) {
      return msg;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return error instanceof Error ? error.message : String(error);
}

function mapLifecyclePgError(error: unknown): never {
  const msg = extractPgMessage(error).toLowerCase();
  if (msg.includes("not found")) {
    throw new ActionError(ar.lifecycle.errors.notFound);
  }
  if (msg.includes("must be in trash")) {
    throw new ActionError(ar.lifecycle.errors.mustTrashFirst);
  }
  if (msg.includes("cannot be permanently deleted")) {
    throw new ActionError(ar.lifecycle.errors.hasHistoryCannotPurge);
  }
  if (msg.includes("already voided")) {
    throw new ActionError(ar.lifecycle.errors.alreadyVoided);
  }
  if (msg.includes("already anonymized") || msg.includes("cannot restore anonymized")) {
    throw new ActionError(ar.lifecycle.errors.alreadyAnonymized);
  }
  if (msg.includes("cannot delete attended appointment")) {
    throw new ActionError(ar.lifecycle.errors.attendedCannotDelete);
  }
  if (msg.includes("void reason is required")) {
    throw new ActionError(ar.lifecycle.errors.reasonRequired);
  }
  throw error;
}

function revalidateCorePaths(extra?: string) {
  revalidatePath("/");
  revalidatePath("/clients");
  revalidatePath("/specialists");
  revalidatePath("/services");
  revalidatePath("/calendar");
  revalidatePath("/followups");
  revalidatePath("/finance");
  revalidatePath("/audit");
  if (extra) revalidatePath(extra);
}

function checkConfirmation(typed: string, entityName: string) {
  const t = typed.trim();
  if (t !== ar.lifecycle.typedConfirmWord && t !== entityName.trim()) {
    throw new ActionError(ar.lifecycle.errors.confirmationMismatch);
  }
}

// ---------------------------------------------------------------------------
// Previews (consequences for confirmation dialogs)
// ---------------------------------------------------------------------------

export async function previewClientConsequences(
  raw: unknown,
): Promise<ActionResult<ClientConsequences>> {
  return withStaffAction(entityPreviewSchema, raw, async (input, { db }) => {
    const info = await getClientConsequences(db, input.id);
    if (!info) throw new ActionError(ar.lifecycle.errors.notFound);
    return info;
  });
}

export async function previewSpecialistConsequences(
  raw: unknown,
): Promise<ActionResult<SpecialistConsequences>> {
  return withStaffAction(entityPreviewSchema, raw, async (input, { db }) => {
    const info = await getSpecialistConsequences(db, input.id);
    if (!info) throw new ActionError(ar.lifecycle.errors.notFound);
    return info;
  });
}

export async function previewServiceConsequences(
  raw: unknown,
): Promise<ActionResult<ServiceConsequences>> {
  return withStaffAction(entityPreviewSchema, raw, async (input, { db }) => {
    const info = await getServiceConsequences(db, input.id);
    if (!info) throw new ActionError(ar.lifecycle.errors.notFound);
    return info;
  });
}

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

async function runArchiveClient(
  db: Db,
  actorId: string,
  id: string,
  reason: string,
  cancelFuture: boolean,
): Promise<number> {
  try {
    const res = await db.execute(
      sql`SELECT archive_client(${id}::uuid, ${actorId}::text, ${reason}::text, ${cancelFuture}::boolean) AS result`,
    );
    const result = getRows<{ result: { cancelledFuture?: number } }>(res)[0]?.result;
    return Number(result?.cancelledFuture ?? 0);
  } catch (err) {
    mapLifecyclePgError(err);
  }
}

export async function archiveClientAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; cancelledFutureCount: number }>> {
  return withStaffAction(archiveClientSchema, raw, async (input, { user, db }) => {
    const cancelledFutureCount = await runArchiveClient(
      db,
      user.id,
      input.id,
      input.reason,
      input.cancelFuture,
    );
    await writeAudit(db, user, {
      action: "client.archive",
      entity: "client",
      entityId: input.id,
      summary: { cancelFuture: input.cancelFuture, cancelledFutureCount, hasReason: Boolean(input.reason) },
    });
    revalidateCorePaths(`/clients/${input.id}`);
    return { id: input.id, cancelledFutureCount };
  });
}

async function runTrashClient(
  db: Db,
  actorId: string,
  id: string,
  reason: string,
  cancelFuture: boolean,
): Promise<number> {
  try {
    const res = await db.execute(
      sql`SELECT trash_client(${id}::uuid, ${actorId}::text, ${reason}::text, ${cancelFuture}::boolean) AS result`,
    );
    const result = getRows<{ result: { cancelledFuture?: number } }>(res)[0]?.result;
    return Number(result?.cancelledFuture ?? 0);
  } catch (err) {
    mapLifecyclePgError(err);
  }
}

export async function trashClientAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; cancelledFutureCount: number }>> {
  return withStaffAction(trashClientSchema, raw, async (input, { user, db }) => {
    const cancelledFutureCount = await runTrashClient(
      db,
      user.id,
      input.id,
      input.reason,
      input.cancelFuture,
    );
    await writeAudit(db, user, {
      action: "client.trash",
      entity: "client",
      entityId: input.id,
      summary: { cancelFuture: input.cancelFuture, cancelledFutureCount, hasReason: Boolean(input.reason) },
    });
    revalidateCorePaths(`/clients/${input.id}`);
    return { id: input.id, cancelledFutureCount };
  });
}

async function runRestoreClient(db: Db, id: string): Promise<void> {
  try {
    await db.execute(sql`SELECT restore_client(${id}::uuid)`);
  } catch (err) {
    mapLifecyclePgError(err);
  }
}

export async function restoreClientAction(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(restoreEntitySchema, raw, async (input, { user, db }) => {
    await runRestoreClient(db, input.id);
    await writeAudit(db, user, {
      action: "client.restore",
      entity: "client",
      entityId: input.id,
      summary: {},
    });
    revalidateCorePaths(`/clients/${input.id}`);
    return { id: input.id };
  });
}

export async function purgeOrAnonymizeClientAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; mode: "purged" | "anonymized"; deletedFiles: number }>> {
  return withStaffAction(purgeClientSchema, raw, async (input, { user, db }) => {
    const [client] = await db
      .select({ id: clients.id, fullName: clients.fullName })
      .from(clients)
      .where(eq(clients.id, input.id))
      .limit(1);
    if (!client) throw new ActionError(ar.lifecycle.errors.notFound);
    checkConfirmation(input.confirmation, client.fullName);

    let mode: "purged" | "anonymized" = "purged";
    let deletedFiles = 0;
    try {
      const res = await db.execute(
        sql`SELECT purge_or_anonymize_client(${input.id}::uuid, ${user.id}::text) AS result`,
      );
      const result = getRows<{ result: { mode?: string; filesDeleted?: number } }>(res)[0]?.result;
      mode = result?.mode === "anonymized" ? "anonymized" : "purged";
      deletedFiles = Number(result?.filesDeleted ?? 0);
    } catch (err) {
      mapLifecyclePgError(err);
    }

    await writeAudit(db, user, {
      action: mode === "anonymized" ? "client.anonymize" : "client.purge",
      entity: "client",
      entityId: input.id,
      summary: { mode, deletedFiles },
    });
    revalidateCorePaths(`/clients/${input.id}`);
    return { id: input.id, mode, deletedFiles };
  });
}

// ---------------------------------------------------------------------------
// Specialists
// ---------------------------------------------------------------------------

async function runArchiveSpecialist(
  db: Db,
  actorId: string,
  id: string,
  reason: string,
  cancelFuture: boolean,
): Promise<number> {
  try {
    const res = await db.execute(
      sql`SELECT archive_specialist(${id}::uuid, ${actorId}::text, ${reason}::text, ${cancelFuture}::boolean) AS result`,
    );
    const result = getRows<{ result: { cancelledFuture?: number } }>(res)[0]?.result;
    return Number(result?.cancelledFuture ?? 0);
  } catch (err) {
    mapLifecyclePgError(err);
  }
}

export async function archiveSpecialistAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; cancelledFutureCount: number }>> {
  return withStaffAction(archiveSpecialistSchema, raw, async (input, { user, db }) => {
    const cancelledFutureCount = await runArchiveSpecialist(
      db,
      user.id,
      input.id,
      input.reason,
      input.cancelFuture,
    );
    await writeAudit(db, user, {
      action: "specialist.archive",
      entity: "specialist",
      entityId: input.id,
      summary: { cancelFuture: input.cancelFuture, cancelledFutureCount, hasReason: Boolean(input.reason) },
    });
    revalidateCorePaths(`/specialists/${input.id}`);
    return { id: input.id, cancelledFutureCount };
  });
}

async function runTrashSpecialist(
  db: Db,
  actorId: string,
  id: string,
  reason: string,
  cancelFuture: boolean,
): Promise<number> {
  try {
    const res = await db.execute(
      sql`SELECT trash_specialist(${id}::uuid, ${actorId}::text, ${reason}::text, ${cancelFuture}::boolean) AS result`,
    );
    const result = getRows<{ result: { cancelledFuture?: number } }>(res)[0]?.result;
    return Number(result?.cancelledFuture ?? 0);
  } catch (err) {
    mapLifecyclePgError(err);
  }
}

export async function trashSpecialistAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; cancelledFutureCount: number }>> {
  return withStaffAction(trashSpecialistSchema, raw, async (input, { user, db }) => {
    const cancelledFutureCount = await runTrashSpecialist(
      db,
      user.id,
      input.id,
      input.reason,
      input.cancelFuture,
    );
    await writeAudit(db, user, {
      action: "specialist.trash",
      entity: "specialist",
      entityId: input.id,
      summary: { cancelFuture: input.cancelFuture, cancelledFutureCount, hasReason: Boolean(input.reason) },
    });
    revalidateCorePaths(`/specialists/${input.id}`);
    return { id: input.id, cancelledFutureCount };
  });
}

async function runRestoreSpecialist(db: Db, id: string): Promise<void> {
  try {
    await db.execute(sql`SELECT restore_specialist(${id}::uuid)`);
  } catch (err) {
    mapLifecyclePgError(err);
  }
}

export async function restoreSpecialistAction(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(restoreEntitySchema, raw, async (input, { user, db }) => {
    await runRestoreSpecialist(db, input.id);
    await writeAudit(db, user, {
      action: "specialist.restore",
      entity: "specialist",
      entityId: input.id,
      summary: {},
    });
    revalidateCorePaths(`/specialists/${input.id}`);
    return { id: input.id };
  });
}

export async function purgeSpecialistAction(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(purgeSpecialistSchema, raw, async (input, { user, db }) => {
    const [sp] = await db
      .select({ id: specialists.id, name: specialists.name })
      .from(specialists)
      .where(eq(specialists.id, input.id))
      .limit(1);
    if (!sp) throw new ActionError(ar.lifecycle.errors.notFound);
    checkConfirmation(input.confirmation, sp.name);

    try {
      await db.execute(sql`SELECT purge_specialist(${input.id}::uuid)`);
    } catch (err) {
      mapLifecyclePgError(err);
    }

    await writeAudit(db, user, {
      action: "specialist.purge",
      entity: "specialist",
      entityId: input.id,
      summary: {},
    });
    revalidateCorePaths();
    return { id: input.id };
  });
}

// ---------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------

async function runArchiveService(
  db: Db,
  actorId: string,
  id: string,
  reason: string,
  _cancelFuture: boolean,
): Promise<number> {
  void _cancelFuture;
  try {
    await db.execute(
      sql`SELECT archive_service(${id}::uuid, ${actorId}::text, ${reason}::text)`,
    );
    return 0;
  } catch (err) {
    mapLifecyclePgError(err);
  }
}

export async function archiveServiceAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; cancelledFutureCount: number }>> {
  return withStaffAction(archiveServiceSchema, raw, async (input, { user, db }) => {
    const cancelledFutureCount = await runArchiveService(
      db,
      user.id,
      input.id,
      input.reason,
      input.cancelFuture,
    );
    await writeAudit(db, user, {
      action: "service.archive",
      entity: "service",
      entityId: input.id,
      summary: { cancelFuture: input.cancelFuture, cancelledFutureCount, hasReason: Boolean(input.reason) },
    });
    revalidateCorePaths();
    return { id: input.id, cancelledFutureCount };
  });
}

async function runTrashService(
  db: Db,
  actorId: string,
  id: string,
  reason: string,
  _cancelFuture: boolean,
): Promise<number> {
  void _cancelFuture;
  try {
    await db.execute(
      sql`SELECT trash_service(${id}::uuid, ${actorId}::text, ${reason}::text)`,
    );
    return 0;
  } catch (err) {
    mapLifecyclePgError(err);
  }
}

export async function trashServiceAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; cancelledFutureCount: number }>> {
  return withStaffAction(trashServiceSchema, raw, async (input, { user, db }) => {
    const cancelledFutureCount = await runTrashService(
      db,
      user.id,
      input.id,
      input.reason,
      input.cancelFuture,
    );
    await writeAudit(db, user, {
      action: "service.trash",
      entity: "service",
      entityId: input.id,
      summary: { cancelFuture: input.cancelFuture, cancelledFutureCount, hasReason: Boolean(input.reason) },
    });
    revalidateCorePaths();
    return { id: input.id, cancelledFutureCount };
  });
}

async function runRestoreService(db: Db, id: string): Promise<void> {
  try {
    await db.execute(sql`SELECT restore_service(${id}::uuid)`);
  } catch (err) {
    mapLifecyclePgError(err);
  }
}

export async function restoreServiceAction(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(restoreEntitySchema, raw, async (input, { user, db }) => {
    await runRestoreService(db, input.id);
    await writeAudit(db, user, {
      action: "service.restore",
      entity: "service",
      entityId: input.id,
      summary: {},
    });
    revalidateCorePaths();
    return { id: input.id };
  });
}

export async function purgeServiceAction(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(purgeServiceSchema, raw, async (input, { user, db }) => {
    const [svc] = await db
      .select({ id: services.id, name: services.name })
      .from(services)
      .where(eq(services.id, input.id))
      .limit(1);
    if (!svc) throw new ActionError(ar.lifecycle.errors.notFound);
    checkConfirmation(input.confirmation, svc.name);

    try {
      await db.execute(sql`SELECT purge_service(${input.id}::uuid)`);
    } catch (err) {
      mapLifecyclePgError(err);
    }

    await writeAudit(db, user, {
      action: "service.purge",
      entity: "service",
      entityId: input.id,
      summary: {},
    });
    revalidateCorePaths();
    return { id: input.id };
  });
}

// ---------------------------------------------------------------------------
// Bulk lifecycle (clients / specialists / services: archive / trash / restore)
// ---------------------------------------------------------------------------

export async function bulkLifecycleAction(
  raw: unknown,
): Promise<ActionResult<{ processed: number }>> {
  return withStaffAction(bulkLifecycleSchema, raw, async (input, { user, db }) => {
    let processed = 0;
    for (const id of input.ids) {
      if (input.entity === "client") {
        if (input.operation === "archive") {
          await runArchiveClient(db, user.id, id, input.reason, input.cancelFuture);
        } else if (input.operation === "trash") {
          await runTrashClient(db, user.id, id, input.reason, input.cancelFuture);
        } else {
          await runRestoreClient(db, id);
        }
      } else if (input.entity === "specialist") {
        if (input.operation === "archive") {
          await runArchiveSpecialist(db, user.id, id, input.reason, input.cancelFuture);
        } else if (input.operation === "trash") {
          await runTrashSpecialist(db, user.id, id, input.reason, input.cancelFuture);
        } else {
          await runRestoreSpecialist(db, id);
        }
      } else {
        if (input.operation === "archive") {
          await runArchiveService(db, user.id, id, input.reason, input.cancelFuture);
        } else if (input.operation === "trash") {
          await runTrashService(db, user.id, id, input.reason, input.cancelFuture);
        } else {
          await runRestoreService(db, id);
        }
      }
      processed += 1;
    }

    await writeAudit(db, user, {
      action: `${input.entity}.bulk_${input.operation}`,
      entity: input.entity,
      entityId: null,
      summary: { count: processed, cancelFuture: input.cancelFuture },
    });
    revalidateCorePaths();
    return { processed };
  });
}

// ---------------------------------------------------------------------------
// Financial Voids (append-only reversals, never hard-deleted)
// ---------------------------------------------------------------------------

export async function voidPaymentAction(
  raw: unknown,
): Promise<ActionResult<{ paymentId: string; reversalLedgerId: string }>> {
  return withStaffAction(voidPaymentSchema, raw, async (input, { user, db }) => {
    let reversalLedgerId = "";
    try {
      const res = await db.execute(
        sql`SELECT void_payment(${input.id}::uuid, ${user.id}::text, ${input.reason}::text) AS reversal_ledger_id`,
      );
      reversalLedgerId = String(
        getRows<{ reversal_ledger_id: string }>(res)[0]?.reversal_ledger_id ?? "",
      );
    } catch (err) {
      mapLifecyclePgError(err);
    }

    await writeAudit(db, user, {
      action: "payment.void",
      entity: "payment",
      entityId: input.id,
      summary: { reversalLedgerId, hasReason: true },
    });
    revalidateCorePaths();
    return { paymentId: input.id, reversalLedgerId };
  });
}

export async function voidPayoutAction(
  raw: unknown,
): Promise<ActionResult<{ payoutId: string; specialistId: string }>> {
  return withStaffAction(voidPayoutSchema, raw, async (input, { user, db }) => {
    const [existing] = await db
      .select({ specialistId: sql<string>`specialist_id` })
      .from(sql`specialist_payouts`)
      .where(sql`id = ${input.id}::uuid`)
      .limit(1);
    const specialistId = existing?.specialistId ?? "";
    try {
      await db.execute(
        sql`SELECT void_payout(${input.id}::uuid, ${user.id}::text, ${input.reason}::text)`,
      );
    } catch (err) {
      mapLifecyclePgError(err);
    }

    await writeAudit(db, user, {
      action: "payout.void",
      entity: "specialist_payout",
      entityId: input.id,
      summary: { specialistId, hasReason: true },
    });
    revalidateCorePaths(specialistId ? `/specialists/${specialistId}` : undefined);
    return { payoutId: input.id, specialistId };
  });
}

// ---------------------------------------------------------------------------
// Non-financial hard deletes (appointment, followup, assessment report/file)
// ---------------------------------------------------------------------------

export async function deleteAppointmentAction(
  raw: unknown,
): Promise<ActionResult<{ deletedCount: number }>> {
  return withStaffAction(deleteAppointmentSchema, raw, async (input, { user, db }) => {
    let deletedCount = 0;
    try {
      const res = await db.execute(
        sql`SELECT delete_appointment(${input.id}::uuid, ${input.scope}::text) AS deleted_count`,
      );
      deletedCount = Number(getRows<{ deleted_count: number }>(res)[0]?.deleted_count ?? 0);
    } catch (err) {
      mapLifecyclePgError(err);
    }

    await writeAudit(db, user, {
      action: "appointment.delete",
      entity: "appointment",
      entityId: input.id,
      summary: { scope: input.scope, deletedCount },
    });
    revalidateCorePaths();
    return { deletedCount };
  });
}

export async function deleteFollowupAction(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(deleteSimpleEntitySchema, raw, async (input, { user, db }) => {
    const [deleted] = await db
      .delete(followups)
      .where(eq(followups.id, input.id))
      .returning({ id: followups.id, clientId: followups.clientId });
    if (!deleted) throw new ActionError(ar.lifecycle.errors.notFound);

    await writeAudit(db, user, {
      action: "followup.delete",
      entity: "followup",
      entityId: deleted.id,
      summary: { clientId: deleted.clientId },
    });
    revalidatePath("/followups");
    revalidatePath(`/clients/${deleted.clientId}`);
    return { id: deleted.id };
  });
}

export async function deleteAssessmentReportAction(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(deleteSimpleEntitySchema, raw, async (input, { user, db }) => {
    const [existing] = await db
      .select({
        id: assessmentReports.id,
        clientId: assessmentReports.clientId,
        fileKey: assessmentReports.fileKey,
      })
      .from(assessmentReports)
      .where(eq(assessmentReports.id, input.id))
      .limit(1);
    if (!existing) throw new ActionError(ar.lifecycle.errors.notFound);

    await db.transaction(async (tx) => {
      if (existing.fileKey) {
        await tx
          .delete(assessmentFiles)
          .where(eq(assessmentFiles.fileKey, existing.fileKey));
      }
      await tx.delete(assessmentFiles).where(eq(assessmentFiles.reportId, existing.id));
      await tx.delete(assessmentReports).where(eq(assessmentReports.id, existing.id));
    });

    await writeAudit(db, user, {
      action: "assessment.delete",
      entity: "assessment_report",
      entityId: existing.id,
      summary: { clientId: existing.clientId, hadFile: Boolean(existing.fileKey) },
    });
    revalidatePath(`/clients/${existing.clientId}`);
    return { id: existing.id };
  });
}

export async function deleteAssessmentFileAction(
  raw: unknown,
): Promise<ActionResult<{ reportId: string }>> {
  return withStaffAction(deleteSimpleEntitySchema, raw, async (input, { user, db }) => {
    const [existing] = await db
      .select({
        id: assessmentReports.id,
        clientId: assessmentReports.clientId,
        fileKey: assessmentReports.fileKey,
      })
      .from(assessmentReports)
      .where(eq(assessmentReports.id, input.id))
      .limit(1);
    if (!existing) throw new ActionError(ar.lifecycle.errors.notFound);

    await db.transaction(async (tx) => {
      if (existing.fileKey) {
        await tx
          .delete(assessmentFiles)
          .where(eq(assessmentFiles.fileKey, existing.fileKey));
      }
      await tx.delete(assessmentFiles).where(eq(assessmentFiles.reportId, existing.id));
      await tx
        .update(assessmentReports)
        .set({
          fileKey: null,
          fileName: null,
          fileContentType: null,
          fileSize: null,
          updatedAt: new Date(),
        })
        .where(eq(assessmentReports.id, existing.id));
    });

    await writeAudit(db, user, {
      action: "assessment_file.delete",
      entity: "assessment_file",
      entityId: existing.id,
      summary: { clientId: existing.clientId },
    });
    revalidatePath(`/clients/${existing.clientId}`);
    return { reportId: existing.id };
  });
}
