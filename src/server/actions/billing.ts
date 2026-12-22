"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { clients, getRows, ledgerEntries, payments, sessions, specialists } from "@/db";
import { writeAudit } from "@/lib/audit";
import { ar } from "@/lib/i18n/ar";
import { parseToPiasters, piastersToDecimalString } from "@/lib/money";
import { ActionError, withStaffAction, type ActionResult } from "@/lib/server-action";
import { insertAssessmentReport } from "@/server/actions/assessments";
import {
  appointmentIdSchema,
  cancelAppointmentSqlSchema,
  markAttendedSchema,
  recordPaymentSchema,
} from "@/lib/validators/billing";

/** Map low-level SQL function failures to Arabic UI messages (no SQL text leaks). */
function mapDbError(error: unknown): ActionError {
  const parts: string[] = [];
  let current: unknown = error;
  for (let i = 0; i < 6 && current; i += 1) {
    const m = (current as { message?: string }).message;
    if (typeof m === "string" && m) parts.push(m);
    current = (current as { cause?: unknown }).cause;
  }
  const message = parts.join("\n");
  if (message.includes("already attended")) return new ActionError(ar.appointmentErrors.conflict);
  if (message.includes("not scheduled")) return new ActionError(ar.appointmentErrors.notScheduled);
  if (message.includes("not attended")) return new ActionError(ar.appointmentErrors.notScheduled);
  if (message.includes("not found")) return new ActionError(ar.actionErrors.notFound);
  if (message.includes("does not offer")) return new ActionError(ar.appointmentErrors.serviceNotOffered);
  if (message.includes("invalid discount")) return new ActionError(ar.actionErrors.invalidInput);
  if (message.includes("invalid payment method")) return new ActionError(ar.actionErrors.invalidInput);
  return new ActionError(ar.actionErrors.generic);
}

export async function recordPayment(
  raw: unknown,
): Promise<ActionResult<{ id: string; balanceAfter: number }>> {
  return withStaffAction(recordPaymentSchema, raw, async (input, { user, db }) => {
    const amountPiasters = parseToPiasters(input.amount);
    if (amountPiasters <= 0) throw new ActionError(ar.validation.moneyPositive);

    const [client] = await db
      .select({ id: clients.id, archivedAt: clients.archivedAt })
      .from(clients)
      .where(sql`${clients.id} = ${input.clientId}`)
      .limit(1);
    if (!client || client.archivedAt) throw new ActionError(ar.actionErrors.notFound);
    if (input.restrictedSpecialistId) {
      const [spec] = await db
        .select({ id: specialists.id })
        .from(specialists)
        .where(sql`${specialists.id} = ${input.restrictedSpecialistId}`)
        .limit(1);
      if (!spec) throw new ActionError(ar.actionErrors.notFound);
    }

    const isRefund = input.kind === "refund";
    const signed = isRefund ? -amountPiasters : amountPiasters;
    let paymentId = "";
    await db.transaction(async (tx) => {
      const [payment] = await tx
        .insert(payments)
        .values({
          clientId: input.clientId,
          amount: piastersToDecimalString(amountPiasters),
          method: input.method,
          kind: input.kind,
          restrictedSpecialistId: input.restrictedSpecialistId ?? null,
          note: input.note,
        })
        .returning({ id: payments.id });
      paymentId = payment.id;
      await tx.insert(ledgerEntries).values({
        clientId: input.clientId,
        entryType: isRefund ? "refund" : "payment",
        amount: piastersToDecimalString(signed),
        fundSpecialistId: input.restrictedSpecialistId ?? null,
        refPaymentId: payment.id,
      });
    });

    const balanceRes = await db.execute(
      sql`SELECT balance FROM client_balances WHERE client_id = ${input.clientId}`,
    );
    const balanceRow = getRows<{ balance: unknown }>(balanceRes)[0];
    const balanceAfter = parseToPiasters(String(balanceRow?.balance ?? "0"));

    await writeAudit(db, user, {
      action: "payment.record",
      entity: "payment",
      entityId: paymentId,
      summary: {
        kind: input.kind,
        method: input.method,
        amountPiasters,
        restricted: Boolean(input.restrictedSpecialistId),
      },
    });
    revalidatePath(`/clients/${input.clientId}`);
    revalidatePath("/clients");
    return { id: paymentId, balanceAfter };
  });
}

export async function markAttended(
  raw: unknown,
): Promise<ActionResult<{ sessionId: string }>> {
  return withStaffAction(markAttendedSchema, raw, async (input, { user, db }) => {
    const discountDecimal = input.discountOverride
      ? piastersToDecimalString(parseToPiasters(input.discountOverride))
      : null;
    const payNow = parseToPiasters(input.payNowAmount ?? "0");
    if (payNow < 0) throw new ActionError(ar.validation.moneyNonNegative);
    if (payNow > 0 && !input.payMethod) throw new ActionError(ar.validation.required);

    let sessionId: string;
    try {
      const res = await db.execute(
        sql`SELECT mark_attended(${input.appointmentId}::uuid, ${discountDecimal}::numeric, ${piastersToDecimalString(payNow)}::numeric, ${input.payMethod ?? null}::text) AS session_id`,
      );
      const rows = getRows<{ session_id: unknown }>(res);
      sessionId = String(rows[0]!.session_id);
    } catch (error) {
      throw mapDbError(error);
    }

    if (input.assessment) {
      await insertAssessmentReport(db, sessionId, {
        testName: input.assessment.testName,
        resultSummary: input.assessment.resultSummary,
        reportText: input.assessment.reportText,
        file: input.assessment.file ?? null,
      });
    }

    const [session] = await db
      .select()
      .from(sessions)
      .where(sql`${sessions.id} = ${sessionId}`)
      .limit(1);
    await writeAudit(db, user, {
      action: "attendance.mark",
      entity: "session",
      entityId: sessionId,
      summary: {
        appointmentId: input.appointmentId,
        finalPricePiasters: session ? parseToPiasters(session.snapshotFinalPrice) : null,
        payNowPiasters: payNow,
      },
    });
    revalidatePath("/calendar");
    revalidatePath(`/clients/${session?.clientId ?? ""}`);
    return { sessionId };
  });
}

export async function undoAttendance(
  raw: unknown,
): Promise<ActionResult<{ appointmentId: string }>> {
  return withStaffAction(appointmentIdSchema, raw, async (input, { user, db }) => {
    try {
      await db.execute(sql`SELECT undo_attendance(${input.appointmentId}::uuid)`);
    } catch (error) {
      throw mapDbError(error);
    }
    await writeAudit(db, user, {
      action: "attendance.undo",
      entity: "appointment",
      entityId: input.appointmentId,
      summary: {},
    });
    revalidatePath("/calendar");
    return { appointmentId: input.appointmentId };
  });
}

export async function markNoShow(
  raw: unknown,
): Promise<ActionResult<{ appointmentId: string }>> {
  return withStaffAction(appointmentIdSchema, raw, async (input, { user, db }) => {
    try {
      await db.execute(sql`SELECT mark_no_show(${input.appointmentId}::uuid)`);
    } catch (error) {
      throw mapDbError(error);
    }
    await writeAudit(db, user, {
      action: "attendance.no_show",
      entity: "appointment",
      entityId: input.appointmentId,
      summary: {},
    });
    revalidatePath("/calendar");
    return { appointmentId: input.appointmentId };
  });
}

/** SQL-function twin of the Stage 2 cancel action (now delegates to cancel_appointment). */
export async function cancelAppointmentById(
  raw: unknown,
): Promise<ActionResult<{ appointmentId: string }>> {
  return withStaffAction(cancelAppointmentSqlSchema, raw, async (input, { user, db }) => {
    try {
      await db.execute(
        sql`SELECT cancel_appointment(${input.appointmentId}::uuid, ${input.reason}::text)`,
      );
    } catch (error) {
      throw mapDbError(error);
    }
    await writeAudit(db, user, {
      action: "appointment.cancel",
      entity: "appointment",
      entityId: input.appointmentId,
      summary: { reason: input.reason || null },
    });
    revalidatePath("/calendar");
    return { appointmentId: input.appointmentId };
  });
}
