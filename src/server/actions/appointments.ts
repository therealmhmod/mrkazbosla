"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import {
  appointments,
  clientSpecialistLinks,
  clients,
  services,
  specialistHours,
  specialistServices,
  specialists,
} from "@/db";
import {
  findClientConflicts,
  findSpecialistConflicts,
  listAppointmentsInRange,
} from "@/db/queries/appointments";
import { writeAudit } from "@/lib/audit";
import { addMinutesToTime, recurrenceDates } from "@/lib/appointments";
import { cairoDateString, cairoLocalToInstant, formatTimeCairo } from "@/lib/dates";
import { ar } from "@/lib/i18n/ar";
import { ActionError, withStaffAction, type ActionResult } from "@/lib/server-action";
import {
  checkWorkingHours,
  suggestSlots,
  type WorkingHoursCheck,
} from "@/lib/working-hours";
import {
  cancelAppointmentSchema,
  conflictCheckSchema,
  createAppointmentSchema,
  rescheduleAppointmentSchema,
  updateAppointmentSchema,
} from "@/lib/validators/appointments";

type Db = import("@/db").Db;

function errorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let i = 0; i < 5 && current; i += 1) {
    const code = (current as { code?: string }).code;
    if (typeof code === "string") return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

async function assertBookable(
  db: Db,
  input: { clientId: string; specialistId: string; serviceId: string },
) {
  const [client] = await db.select().from(clients).where(eq(clients.id, input.clientId)).limit(1);
  if (!client || client.archivedAt || client.deletedAt || client.anonymizedAt) {
    throw new ActionError(ar.lifecycle.errors.clientInactiveBook);
  }
  const [specialist] = await db
    .select()
    .from(specialists)
    .where(eq(specialists.id, input.specialistId))
    .limit(1);
  if (!specialist || specialist.archivedAt || specialist.deletedAt || !specialist.active) {
    throw new ActionError(ar.lifecycle.errors.specialistInactiveBook);
  }
  const [service] = await db.select().from(services).where(eq(services.id, input.serviceId)).limit(1);
  if (!service || service.archivedAt || service.deletedAt || !service.active) {
    throw new ActionError(ar.lifecycle.errors.serviceInactiveBook);
  }
  const [offered] = await db
    .select({ id: specialistServices.id })
    .from(specialistServices)
    .where(
      and(
        eq(specialistServices.specialistId, input.specialistId),
        eq(specialistServices.serviceId, input.serviceId),
      ),
    )
    .limit(1);
  if (!offered) throw new ActionError(ar.appointmentErrors.serviceNotOffered);
  return { client, specialist, service };
}

async function assertWithinWorkingHours(
  db: Db,
  specialistId: string,
  date: string,
  time: string,
  durationMinutes: number,
): Promise<WorkingHoursCheck> {
  const hours = await db
    .select()
    .from(specialistHours)
    .where(eq(specialistHours.specialistId, specialistId));
  const check = checkWorkingHours(hours, date, time, addMinutesToTime(time, durationMinutes));
  if (!check.ok) {
    throw new ActionError(
      check.reason === "day_off" ? ar.calendar.dayOff : ar.calendar.outsideHours,
    );
  }
  return check;
}

function slot(date: string, time: string, durationMinutes: number) {
  return {
    startsAt: cairoLocalToInstant(date, time),
    endsAt: cairoLocalToInstant(date, addMinutesToTime(time, durationMinutes)),
  };
}

export async function checkAppointmentConflicts(raw: unknown): Promise<
  ActionResult<{
    specialistConflict: { clientName: string; startTime: string; endTime: string } | null;
    clientConflict: { specialistName: string; startTime: string; endTime: string } | null;
    suggestions: string[];
  }>
> {
  return withStaffAction(conflictCheckSchema, raw, async (input, { db }) => {
    const { startsAt, endsAt } = slot(input.date, input.time, input.durationMinutes);
    const [specConflicts, clientConflicts] = await Promise.all([
      findSpecialistConflicts(db, input.specialistId, startsAt, endsAt, input.excludeAppointmentId),
      findClientConflicts(db, input.clientId, startsAt, endsAt, input.excludeAppointmentId),
    ]);
    const hours = await db
      .select()
      .from(specialistHours)
      .where(eq(specialistHours.specialistId, input.specialistId));
    let suggestions: string[] = [];
    if (specConflicts.length) {
      // Occupancy-aware suggestions: free slots inside the working window.
      const dayStart = cairoLocalToInstant(input.date, "00:00");
      const dayEnd = cairoLocalToInstant(input.date, "23:59");
      const dayAppts = (
        await listAppointmentsInRange(db, dayStart, dayEnd, [input.specialistId])
      ).filter(
        (r) =>
          r.appointment.status !== "cancelled" &&
          r.appointment.status !== "rescheduled" &&
          r.appointment.id !== input.excludeAppointmentId &&
          cairoDateString(r.appointment.startsAt) === input.date,
      );
      const free = suggestSlots(hours, input.date, "00:00", input.durationMinutes, 24).filter((candidate) => {
        const cand = slot(input.date, candidate, input.durationMinutes);
        return !dayAppts.some(
          (r) => r.appointment.startsAt < cand.endsAt && r.appointment.endsAt > cand.startsAt,
        );
      });
      const requested = input.time;
      suggestions = free.filter((s) => s > requested).slice(0, 2);
      if (!suggestions.length) suggestions = free.slice(0, 2);
    }
    return {
      specialistConflict: specConflicts[0]
        ? {
            clientName: specConflicts[0].clientName,
            startTime: formatTimeCairo(specConflicts[0].appointment.startsAt),
            endTime: formatTimeCairo(specConflicts[0].appointment.endsAt),
          }
        : null,
      clientConflict: clientConflicts[0]
        ? {
            specialistName: clientConflicts[0].specialistName,
            startTime: formatTimeCairo(clientConflicts[0].appointment.startsAt),
            endTime: formatTimeCairo(clientConflicts[0].appointment.endsAt),
          }
        : null,
      suggestions,
    };
  });
}

export async function createAppointment(
  raw: unknown,
): Promise<ActionResult<{ ids: string[]; clientConflictWarning: string | null }>> {
  return withStaffAction(createAppointmentSchema, raw, async (input, { user, db }) => {
    const { service } = await assertBookable(db, input);
    const durationMinutes = input.durationMinutes ?? service.durationMinutes;
    const dates = recurrenceDates(input.date, input.recurrenceWeeks);

    for (const date of dates) {
      await assertWithinWorkingHours(db, input.specialistId, date, input.time, durationMinutes);
      const { startsAt, endsAt } = slot(date, input.time, durationMinutes);
      const conflicts = await findSpecialistConflicts(db, input.specialistId, startsAt, endsAt);
      if (conflicts.length) throw new ActionError(ar.appointmentErrors.conflict);
    }

    const firstSlot = slot(dates[0] as string, input.time, durationMinutes);
    const clientConflicts = await findClientConflicts(
      db,
      input.clientId,
      firstSlot.startsAt,
      firstSlot.endsAt,
    );
    const clientConflictWarning = clientConflicts.length
      ? `${ar.appointmentErrors.clientConflict} ${formatTimeCairo(clientConflicts[0]!.appointment.startsAt)} – ${formatTimeCairo(clientConflicts[0]!.appointment.endsAt)}`
      : null;

    const groupId = dates.length > 1 ? crypto.randomUUID() : null;
    const ids: string[] = [];
    try {
      await db.transaction(async (tx) => {
        for (const date of dates) {
          const { startsAt, endsAt } = slot(date, input.time, durationMinutes);
          const [row] = await tx
            .insert(appointments)
            .values({
              clientId: input.clientId,
              specialistId: input.specialistId,
              serviceId: input.serviceId,
              startsAt,
              endsAt,
              status: "scheduled",
              recurrenceGroupId: groupId,
              notes: input.notes,
            })
            .returning({ id: appointments.id });
          ids.push(row.id);
        }
        // Ongoing care link for timeline derivation (Stage 5).
        const [existingLink] = await tx
          .select({ id: clientSpecialistLinks.id })
          .from(clientSpecialistLinks)
          .where(
            and(
              eq(clientSpecialistLinks.clientId, input.clientId),
              eq(clientSpecialistLinks.specialistId, input.specialistId),
              isNull(clientSpecialistLinks.endedAt),
            ),
          )
          .limit(1);
        if (!existingLink) {
          await tx.insert(clientSpecialistLinks).values({
            clientId: input.clientId,
            specialistId: input.specialistId,
            startedAt: firstSlot.startsAt,
          });
        }
      });
    } catch (error) {
      if (errorCode(error) === "23P01") throw new ActionError(ar.appointmentErrors.conflict);
      throw error;
    }

    await writeAudit(db, user, {
      action: "appointment.create",
      entity: "appointment",
      entityId: ids[0] ?? null,
      summary: { count: ids.length },
    });
    revalidatePath("/calendar");
    return { ids, clientConflictWarning };
  });
}

export async function updateAppointment(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(updateAppointmentSchema, raw, async (input, { user, db }) => {
    const [existing] = await db
      .select()
      .from(appointments)
      .where(eq(appointments.id, input.id))
      .limit(1);
    if (!existing) throw new ActionError(ar.actionErrors.notFound);
    if (existing.status !== "scheduled") throw new ActionError(ar.appointmentErrors.notScheduled);

    await assertWithinWorkingHours(db, existing.specialistId, input.date, input.time, input.durationMinutes);
    const { startsAt, endsAt } = slot(input.date, input.time, input.durationMinutes);
    const conflicts = await findSpecialistConflicts(db, existing.specialistId, startsAt, endsAt, input.id);
    if (conflicts.length) throw new ActionError(ar.appointmentErrors.conflict);

    try {
      const [row] = await db
        .update(appointments)
        .set({ startsAt, endsAt, notes: input.notes, updatedAt: new Date() })
        .where(and(eq(appointments.id, input.id), eq(appointments.status, "scheduled")))
        .returning({ id: appointments.id });
      if (!row) throw new ActionError(ar.appointmentErrors.notScheduled);
    } catch (error) {
      if (errorCode(error) === "23P01") throw new ActionError(ar.appointmentErrors.conflict);
      throw error;
    }

    await writeAudit(db, user, {
      action: "appointment.update",
      entity: "appointment",
      entityId: input.id,
      summary: {},
    });
    revalidatePath("/calendar");
    return { id: input.id };
  });
}

export async function cancelAppointment(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(cancelAppointmentSchema, raw, async (input, { user, db }) => {
    try {
      await db.execute(
        sql`SELECT cancel_appointment(${input.id}::uuid, ${input.reason}::text)`,
      );
    } catch (error) {
      let message = "";
      let current: unknown = error;
      for (let i = 0; i < 5 && current; i += 1) {
        const m = (current as { message?: string }).message;
        if (typeof m === "string" && m.includes("Failed query")) {
          current = (current as { cause?: unknown }).cause;
          continue;
        }
        if (typeof m === "string") message = m;
        break;
      }
      if (message.includes("not found")) throw new ActionError(ar.actionErrors.notFound);
      if (message.includes("not scheduled")) {
        throw new ActionError(ar.appointmentErrors.notScheduled);
      }
      throw error;
    }

    await writeAudit(db, user, {
      action: "appointment.cancel",
      entity: "appointment",
      entityId: input.id,
      summary: { reason: input.reason || null },
    });
    revalidatePath("/calendar");
    return { id: input.id };
  });
}

export async function rescheduleAppointment(
  raw: unknown,
): Promise<ActionResult<{ id: string; fromId: string }>> {
  return withStaffAction(rescheduleAppointmentSchema, raw, async (input, { user, db }) => {
    const [existing] = await db
      .select()
      .from(appointments)
      .where(eq(appointments.id, input.id))
      .limit(1);
    if (!existing) throw new ActionError(ar.actionErrors.notFound);
    if (existing.status !== "scheduled") throw new ActionError(ar.appointmentErrors.notScheduled);

    const durationMinutes = Math.round(
      (existing.endsAt.getTime() - existing.startsAt.getTime()) / 60000,
    );
    await assertWithinWorkingHours(db, existing.specialistId, input.date, input.time, durationMinutes);
    const { startsAt, endsAt } = slot(input.date, input.time, durationMinutes);
    const conflicts = await findSpecialistConflicts(db, existing.specialistId, startsAt, endsAt, input.id);
    if (conflicts.length) throw new ActionError(ar.appointmentErrors.conflict);

    let newId = "";
    try {
      await db.transaction(async (tx) => {
        const [locked] = await tx
          .select({ id: appointments.id, status: appointments.status })
          .from(appointments)
          .where(eq(appointments.id, input.id))
          .for("update");
        if (!locked || locked.status !== "scheduled") {
          throw new ActionError(ar.appointmentErrors.notScheduled);
        }
        const [created] = await tx
          .insert(appointments)
          .values({
            clientId: existing.clientId,
            specialistId: existing.specialistId,
            serviceId: existing.serviceId,
            startsAt,
            endsAt,
            status: "scheduled",
            rescheduledFromId: input.id,
            recurrenceGroupId: existing.recurrenceGroupId,
            notes: existing.notes,
          })
          .returning({ id: appointments.id });
        newId = created.id;
        await tx
          .update(appointments)
          .set({ status: "rescheduled", updatedAt: new Date() })
          .where(eq(appointments.id, input.id));
      });
    } catch (error) {
      if (error instanceof ActionError) throw error;
      if (errorCode(error) === "23P01") throw new ActionError(ar.appointmentErrors.conflict);
      throw error;
    }

    await writeAudit(db, user, {
      action: "appointment.reschedule",
      entity: "appointment",
      entityId: newId,
      summary: { fromId: input.id },
    });
    revalidatePath("/calendar");
    return { id: newId, fromId: input.id };
  });
}
