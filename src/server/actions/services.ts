"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { services } from "@/db";
import { writeAudit } from "@/lib/audit";
import { ar } from "@/lib/i18n/ar";
import { parseToPiasters, piastersToDecimalString } from "@/lib/money";
import { ActionError, withStaffAction, type ActionResult } from "@/lib/server-action";
import {
  idInputSchema,
  serviceInputSchema,
  setActiveInputSchema,
} from "@/lib/validators/core";

export async function saveService(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(serviceInputSchema, raw, async (input, { user, db }) => {
    const pricePiasters = parseToPiasters(input.price);
    if (pricePiasters <= 0) throw new ActionError(ar.validation.moneyPositive);
    const values = {
      name: input.name,
      category: input.category,
      price: piastersToDecimalString(pricePiasters),
      durationMinutes: input.durationMinutes,
      isAssessment: input.isAssessment,
      active: input.active,
      updatedAt: new Date(),
    };

    if (input.id) {
      const [row] = await db
        .update(services)
        .set(values)
        .where(eq(services.id, input.id))
        .returning({ id: services.id });
      if (!row) throw new ActionError(ar.actionErrors.notFound);
      await writeAudit(db, user, {
        action: "service.update",
        entity: "service",
        entityId: row.id,
        summary: { pricePiasters, active: input.active },
      });
      revalidatePath("/services");
      return { id: row.id };
    }

    const [row] = await db.insert(services).values(values).returning({ id: services.id });
    await writeAudit(db, user, {
      action: "service.create",
      entity: "service",
      entityId: row.id,
      summary: { pricePiasters, isAssessment: input.isAssessment },
    });
    revalidatePath("/services");
    return { id: row.id };
  });
}

export async function setServiceActive(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(setActiveInputSchema, raw, async (input, { user, db }) => {
    const [row] = await db
      .update(services)
      .set({ active: input.active, updatedAt: new Date() })
      .where(eq(services.id, input.id))
      .returning({ id: services.id });
    if (!row) throw new ActionError(ar.actionErrors.notFound);
    await writeAudit(db, user, {
      action: input.active ? "service.activate" : "service.deactivate",
      entity: "service",
      entityId: row.id,
      summary: {},
    });
    revalidatePath("/services");
    return { id: row.id };
  });
}

export async function archiveService(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(idInputSchema, raw, async (input, { user, db }) => {
    const [row] = await db
      .update(services)
      .set({
        archivedAt: new Date(),
        archivedBy: user.id,
        active: false,
        updatedAt: new Date(),
      })
      .where(eq(services.id, input.id))
      .returning({ id: services.id });
    if (!row) throw new ActionError(ar.actionErrors.notFound);
    await writeAudit(db, user, {
      action: "service.archive",
      entity: "service",
      entityId: row.id,
      summary: {},
    });
    revalidatePath("/services");
    return { id: row.id };
  });
}
