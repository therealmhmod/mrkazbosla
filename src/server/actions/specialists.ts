"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { services, specialistHours, specialistServices, specialists } from "@/db";
import { writeAudit } from "@/lib/audit";
import { ar } from "@/lib/i18n/ar";
import {
  isShareWithinPrice,
  parseToPiasters,
  piastersToDecimalString,
} from "@/lib/money";
import { ActionError, withStaffAction, type ActionResult } from "@/lib/server-action";
import {
  idInputSchema,
  specialistHoursInputSchema,
  specialistInputSchema,
  specialistServicesInputSchema,
} from "@/lib/validators/core";

export async function saveSpecialist(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(specialistInputSchema, raw, async (input, { user, db }) => {
    const values = {
      name: input.name,
      specialty: input.specialty,
      phone: input.phone,
      email: input.email,
      color: input.color,
      active: input.active,
      updatedAt: new Date(),
    };

    if (input.id) {
      const [row] = await db
        .update(specialists)
        .set(values)
        .where(eq(specialists.id, input.id))
        .returning({ id: specialists.id });
      if (!row) throw new ActionError(ar.actionErrors.notFound);
      await writeAudit(db, user, {
        action: "specialist.update",
        entity: "specialist",
        entityId: row.id,
        summary: { active: input.active },
      });
      revalidatePath("/specialists");
      revalidatePath(`/specialists/${row.id}`);
      return { id: row.id };
    }

    const [row] = await db.insert(specialists).values(values).returning({ id: specialists.id });
    await writeAudit(db, user, {
      action: "specialist.create",
      entity: "specialist",
      entityId: row.id,
      summary: {},
    });
    revalidatePath("/specialists");
    return { id: row.id };
  });
}

export async function archiveSpecialist(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(idInputSchema, raw, async (input, { user, db }) => {
    const [row] = await db
      .update(specialists)
      .set({ archivedAt: new Date(), active: false, updatedAt: new Date() })
      .where(eq(specialists.id, input.id))
      .returning({ id: specialists.id });
    if (!row) throw new ActionError(ar.actionErrors.notFound);
    await writeAudit(db, user, {
      action: "specialist.archive",
      entity: "specialist",
      entityId: row.id,
      summary: {},
    });
    revalidatePath("/specialists");
    return { id: row.id };
  });
}

/**
 * Replace the specialist's service matrix in one transaction: available rows
 * are upserted with their fixed share, unavailable rows are removed.
 */
export async function saveSpecialistServices(
  raw: unknown,
): Promise<ActionResult<{ specialistId: string; count: number }>> {
  return withStaffAction(specialistServicesInputSchema, raw, async (input, { user, db }) => {
    const [specialist] = await db
      .select({ id: specialists.id })
      .from(specialists)
      .where(eq(specialists.id, input.specialistId))
      .limit(1);
    if (!specialist) throw new ActionError(ar.actionErrors.notFound);

    const priceByService = new Map<string, number>();
    for (const row of input.rows) {
      const [service] = await db
        .select({ price: services.price })
        .from(services)
        .where(eq(services.id, row.serviceId))
        .limit(1);
      if (!service) throw new ActionError(ar.actionErrors.notFound);
      priceByService.set(row.serviceId, parseToPiasters(service.price));
    }

    let count = 0;
    await db.transaction(async (tx) => {
      for (const row of input.rows) {
        if (!row.available) {
          await tx
            .delete(specialistServices)
            .where(
              and(
                eq(specialistServices.specialistId, input.specialistId),
                eq(specialistServices.serviceId, row.serviceId),
              ),
            );
          continue;
        }
        const share = parseToPiasters(row.specialistShare);
        const price = priceByService.get(row.serviceId) ?? 0;
        if (!isShareWithinPrice(price, share)) {
          throw new ActionError(ar.validation.shareExceedsPrice);
        }
        await tx
          .insert(specialistServices)
          .values({
            specialistId: input.specialistId,
            serviceId: row.serviceId,
            specialistShare: piastersToDecimalString(share),
          })
          .onConflictDoUpdate({
            target: [specialistServices.specialistId, specialistServices.serviceId],
            set: {
              specialistShare: piastersToDecimalString(share),
              updatedAt: new Date(),
            },
          });
        count += 1;
      }
    });

    await writeAudit(db, user, {
      action: "specialist.services.update",
      entity: "specialist",
      entityId: input.specialistId,
      summary: { offeredServices: count },
    });
    revalidatePath(`/specialists/${input.specialistId}`);
    return { specialistId: input.specialistId, count };
  });
}

export async function saveSpecialistHours(
  raw: unknown,
): Promise<ActionResult<{ specialistId: string }>> {
  return withStaffAction(specialistHoursInputSchema, raw, async (input, { user, db }) => {
    for (const day of input.days) {
      if (!day.isDayOff) {
        if (!day.startTime || !day.endTime || day.startTime >= day.endTime) {
          throw new ActionError(ar.validation.required);
        }
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(specialistHours)
        .where(eq(specialistHours.specialistId, input.specialistId));
      for (const day of input.days) {
        await tx.insert(specialistHours).values({
          specialistId: input.specialistId,
          dayOfWeek: day.dayOfWeek,
          startTime: day.isDayOff ? null : day.startTime,
          endTime: day.isDayOff ? null : day.endTime,
          isDayOff: day.isDayOff,
        });
      }
    });

    await writeAudit(db, user, {
      action: "specialist.hours.update",
      entity: "specialist",
      entityId: input.specialistId,
      summary: {},
    });
    revalidatePath(`/specialists/${input.specialistId}`);
    return { specialistId: input.specialistId };
  });
}
