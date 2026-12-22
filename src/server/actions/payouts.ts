"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { revalidatePath } from "next/cache";

import { specialists, specialistPayouts } from "@/db";
import { writeAudit } from "@/lib/audit";
import { ar } from "@/lib/i18n/ar";
import { parseToPiasters, piastersToDecimalString } from "@/lib/money";
import { ActionError, withStaffAction, type ActionResult } from "@/lib/server-action";
import { paymentMethodSchema } from "@/lib/validators/billing";
import { uuidSchema, moneyStringSchema } from "@/lib/validators/core";

const recordPayoutSchema = z.object({
  specialistId: uuidSchema,
  amount: moneyStringSchema,
  method: paymentMethodSchema,
  paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  note: z.string().trim().max(500).default(""),
});

export async function recordPayout(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(recordPayoutSchema, raw, async (input, { user, db }) => {
    const amountPiasters = parseToPiasters(input.amount);
    if (amountPiasters <= 0) throw new ActionError(ar.validation.moneyPositive);

    const [specialist] = await db
      .select({ id: specialists.id, archivedAt: specialists.archivedAt })
      .from(specialists)
      .where(eq(specialists.id, input.specialistId))
      .limit(1);
    if (!specialist || specialist.archivedAt) throw new ActionError(ar.actionErrors.notFound);

    const paidAt = input.paidAt ? new Date(`${input.paidAt}T12:00:00Z`) : new Date();
    const [row] = await db
      .insert(specialistPayouts)
      .values({
        specialistId: input.specialistId,
        amount: piastersToDecimalString(amountPiasters),
        method: input.method,
        paidAt,
        note: input.note,
      })
      .returning({ id: specialistPayouts.id });

    await writeAudit(db, user, {
      action: "payout.record",
      entity: "specialist_payout",
      entityId: row.id,
      summary: { specialistId: input.specialistId, amountPiasters, method: input.method },
    });
    revalidatePath(`/specialists/${input.specialistId}`);
    revalidatePath("/finance");
    return { id: row.id };
  });
}
