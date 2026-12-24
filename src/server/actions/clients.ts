"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { clientRelations, clients } from "@/db";
import { writeAudit } from "@/lib/audit";
import { ar } from "@/lib/i18n/ar";
import { parseToPiasters, piastersToDecimalString } from "@/lib/money";
import { ActionError, withStaffAction, type ActionResult } from "@/lib/server-action";
import { clientInputSchema, idInputSchema } from "@/lib/validators/core";

function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function saveClient(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(clientInputSchema, raw, async (input, { user, db }) => {
    const discountPiasters = parseToPiasters(input.defaultDiscount);
    if (discountPiasters < 0) throw new ActionError(ar.validation.moneyNonNegative);

    const values = {
      fullName: input.fullName,
      phone: input.phone,
      secondPhone: emptyToNull(input.secondPhone),
      whatsappPhone: emptyToNull(input.whatsappPhone),
      dateOfBirth: input.dateOfBirth,
      gender: input.gender,
      isChild: input.isChild,
      guardianName: emptyToNull(input.guardianName),
      guardianRelation: emptyToNull(input.guardianRelation),
      guardianPhone: emptyToNull(input.guardianPhone),
      guardianSecondPhone: emptyToNull(input.guardianSecondPhone),
      caseSummary: input.caseSummary,
      referralSource: emptyToNull(input.referralSource),
      defaultDiscount: piastersToDecimalString(discountPiasters),
      discountReason: emptyToNull(input.discountReason),
      status: input.status,
      updatedAt: new Date(),
    };

    let clientId: string;
    let action: string;
    if (input.id) {
      const [row] = await db
        .update(clients)
        .set(values)
        .where(eq(clients.id, input.id))
        .returning({ id: clients.id });
      if (!row) throw new ActionError(ar.actionErrors.notFound);
      clientId = row.id;
      action = "client.update";
    } else {
      const [row] = await db.insert(clients).values(values).returning({ id: clients.id });
      clientId = row.id;
      action = "client.create";
    }

    // Replace related-client links wholesale with the form's selection.
    await db.transaction(async (tx) => {
      await tx.delete(clientRelations).where(eq(clientRelations.clientId, clientId));
      for (const rel of input.related) {
        if (rel.clientId === clientId) continue;
        await tx
          .insert(clientRelations)
          .values({
            clientId,
            relatedClientId: rel.clientId,
            relationType: rel.relationType,
          })
          .onConflictDoNothing();
      }
    });

    await writeAudit(db, user, {
      action,
      entity: "client",
      entityId: clientId,
      summary: { status: input.status, isChild: input.isChild },
    });
    revalidatePath("/clients");
    revalidatePath(`/clients/${clientId}/edit`);
    return { id: clientId };
  });
}

export async function archiveClient(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(idInputSchema, raw, async (input, { user, db }) => {
    const [row] = await db
      .update(clients)
      .set({
        archivedAt: new Date(),
        archivedBy: user.id,
        status: "inactive",
        updatedAt: new Date(),
      })
      .where(eq(clients.id, input.id))
      .returning({ id: clients.id });
    if (!row) throw new ActionError(ar.actionErrors.notFound);
    await writeAudit(db, user, {
      action: "client.archive",
      entity: "client",
      entityId: row.id,
      summary: {},
    });
    revalidatePath("/clients");
    revalidatePath(`/clients/${row.id}`);
    return { id: row.id };
  });
}
