import { z } from "zod";

import { ar } from "@/lib/i18n/ar";
import { uuidSchema } from "@/lib/validators/core";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: ar.validation.dateInvalid });
const timeString = z.string().regex(/^\d{2}:\d{2}$/, { message: ar.validation.required });

export const createAppointmentSchema = z.object({
  clientId: uuidSchema,
  specialistId: uuidSchema,
  serviceId: uuidSchema,
  date: dateString,
  time: timeString,
  durationMinutes: z.coerce.number().int().min(5).max(480).optional(),
  recurrenceWeeks: z.coerce.number().int().min(1).max(52).default(1),
  notes: z.string().trim().max(2000).default(""),
});

export const updateAppointmentSchema = z.object({
  id: uuidSchema,
  date: dateString,
  time: timeString,
  durationMinutes: z.coerce.number().int().min(5).max(480),
  notes: z.string().trim().max(2000).default(""),
});

export const cancelAppointmentSchema = z.object({
  id: uuidSchema,
  reason: z.string().trim().max(120).default(""),
});

export const rescheduleAppointmentSchema = z.object({
  id: uuidSchema,
  date: dateString,
  time: timeString,
});

export const conflictCheckSchema = z.object({
  clientId: uuidSchema,
  specialistId: uuidSchema,
  date: dateString,
  time: timeString,
  durationMinutes: z.coerce.number().int().min(5).max(480),
  excludeAppointmentId: uuidSchema.optional(),
});

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;
export type UpdateAppointmentInput = z.infer<typeof updateAppointmentSchema>;
export type CancelAppointmentInput = z.infer<typeof cancelAppointmentSchema>;
export type RescheduleAppointmentInput = z.infer<typeof rescheduleAppointmentSchema>;
export type ConflictCheckInput = z.infer<typeof conflictCheckSchema>;
