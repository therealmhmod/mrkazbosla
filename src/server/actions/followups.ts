"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { followups, settings } from "@/db";
import { writeAudit } from "@/lib/audit";
import { ar } from "@/lib/i18n/ar";
import { ActionError, withStaffAction, type ActionResult } from "@/lib/server-action";
import {
  saveSettingsSchema,
  updateFollowupSchema,
} from "@/lib/validators/followups";

export async function updateFollowup(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(updateFollowupSchema, raw, async (input, { user, db }) => {
    const [existing] = await db
      .select()
      .from(followups)
      .where(eq(followups.id, input.id))
      .limit(1);
    if (!existing) throw new ActionError(ar.actionErrors.notFound);

    const patch: Partial<typeof followups.$inferInsert> = { updatedAt: new Date() };
    if (input.status !== undefined) patch.status = input.status;
    if (input.note !== undefined) patch.note = input.note;
    if (input.channel !== undefined) patch.channel = input.channel;
    if (input.status === "done") {
      patch.doneBy = user.id;
      patch.doneAt = new Date();
    }
    if (input.status !== undefined && input.status !== "done") {
      patch.doneBy = null;
      patch.doneAt = null;
    }

    const [row] = await db
      .update(followups)
      .set(patch)
      .where(eq(followups.id, input.id))
      .returning({ id: followups.id });
    if (!row) throw new ActionError(ar.actionErrors.notFound);

    await writeAudit(db, user, {
      action: "followup.update",
      entity: "followup",
      entityId: input.id,
      summary: {
        status: input.status ?? existing.status,
        channel: input.channel ?? null,
      },
    });
    revalidatePath("/followups");
    return { id: row.id };
  });
}

export async function saveSettings(
  raw: unknown,
): Promise<ActionResult<{ saved: true }>> {
  return withStaffAction(saveSettingsSchema, raw, async (input, { user, db }) => {
    const entries: Array<[string, string]> = [
      ["whatsapp_template", input.whatsappTemplate],
      ["followup_delay_days", String(input.followupDelayDays)],
      ["center_phone", input.centerPhone],
    ];
    for (const [key, value] of entries) {
      await db
        .insert(settings)
        .values({ key, value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value, updatedAt: new Date() },
        });
    }
    await writeAudit(db, user, {
      action: "settings.update",
      entity: "settings",
      entityId: null,
      summary: { followupDelayDays: input.followupDelayDays },
    });
    revalidatePath("/settings");
    revalidatePath("/followups");
    return { saved: true as const };
  });
}
