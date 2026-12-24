import { z } from "zod";

import {
  addDaysToDateString,
  cairoLocalToInstant,
  cairoWeekStartSaturday,
} from "@/lib/dates";

export const relativeTimeSchema = z.object({
  daysFromToday: z.number().int(),
  time: z.string().regex(/^\d{2}:\d{2}$/),
});

export type RelativeTime = z.infer<typeof relativeTimeSchema>;

export const demoSpecialistSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  specialty: z.string(),
  phone: z.string().regex(/^01[0125]\d{8}$/),
  email: z.email(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  active: z.boolean(),
  lifecycle: z.enum(["active", "archived", "trash"]).optional(),
  lifecycleReason: z.string().optional(),
  services: z.array(
    z.object({
      serviceKey: z.string().min(1),
      specialistShare: z.string(),
    }),
  ),
  hours: z.array(
    z.object({
      dayOfWeek: z.number().int().min(0).max(6),
      isDayOff: z.boolean(),
      startTime: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
      endTime: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
    }),
  ),
});

export const demoServiceSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  category: z.string(),
  price: z.string(),
  durationMinutes: z.number().int().min(15).max(240),
  isAssessment: z.boolean(),
  active: z.boolean(),
  lifecycle: z.enum(["active", "archived", "trash"]).optional(),
  lifecycleReason: z.string().optional(),
});

export const demoClientSchema = z.object({
  key: z.string().min(1),
  fullName: z.string().min(1),
  phone: z.string().regex(/^01[0125]\d{8}$/),
  secondPhone: z.string().nullable().optional(),
  whatsappPhone: z.string().nullable().optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  gender: z.enum(["male", "female"]),
  isChild: z.boolean(),
  guardianName: z.string().nullable().optional(),
  guardianRelation: z.string().nullable().optional(),
  guardianPhone: z.string().nullable().optional(),
  caseSummary: z.string(),
  referralSource: z.string().nullable().optional(),
  defaultDiscount: z.string().default("0.00"),
  discountReason: z.string().nullable().optional(),
  status: z.enum(["new", "active", "inactive"]),
  lifecycle: z.enum(["active", "archived", "trash", "anonymized"]).optional(),
  lifecycleReason: z.string().optional(),
  registeredDaysFromToday: z.number().int().lte(0),
  careLinks: z.array(
    z.object({
      specialistKey: z.string().min(1),
      startedDaysFromToday: z.number().int().lte(0),
      endedDaysFromToday: z.number().int().lte(0).nullable(),
    }),
  ),
  related: z
    .array(
      z.object({
        clientKey: z.string().min(1),
        relationType: z.string(),
      }),
    )
    .default([]),
  heavyTimeline: z
    .object({
      monthsSpan: z.number().int().min(1).max(36),
      attendedSessions: z.number().int().min(1).max(1000),
      paymentsCount: z.number().int().min(1).max(500),
      noShows: z.number().int().min(0).max(200),
      cancellations: z.number().int().min(0).max(200),
      doneFollowups: z.number().int().min(0).max(150),
      specialistKeys: z.array(z.string().min(1)).min(1),
      serviceKey: z.string().min(1),
    })
    .optional(),
});

export const demoAppointmentSchema = z.object({
  key: z.string().min(1),
  clientKey: z.string().min(1),
  specialistKey: z.string().min(1),
  serviceKey: z.string().min(1),
  daysFromToday: z.number().int(),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  durationMinutes: z.number().int().min(15).max(240),
  status: z.enum(["scheduled", "attended", "no_show", "cancelled"]),
  discountOverride: z.string().nullable().optional(),
  payNowAmount: z.string().optional(),
  payNowMethod: z.enum(["cash", "vodafone_cash", "instapay"]).nullable().optional(),
  recurrenceGroupKey: z.string().nullable().optional(),
  notes: z.string().default(""),
  cancelReason: z.string().nullable().optional(),
});

export const demoPaymentSchema = z.object({
  key: z.string().min(1),
  clientKey: z.string().min(1),
  amount: z.string(),
  method: z.enum(["cash", "vodafone_cash", "instapay"]),
  kind: z.enum(["deposit", "session_payment", "refund"]),
  restrictedSpecialistKey: z.string().nullable().optional(),
  daysFromToday: z.number().int().lte(0),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  note: z.string().default(""),
  voidReason: z.string().optional(),
});

export const demoFollowupSchema = z.object({
  key: z.string().min(1),
  clientKey: z.string().min(1),
  /** 0 = current Cairo Saturday-start week, -1 = last week, etc. */
  weekOffset: z.number().int().lte(0),
  /** Days after week_start (0..6) for due_date. */
  dueDayInWeek: z.number().int().min(0).max(6),
  status: z.enum(["pending", "done", "no_answer", "postponed"]),
  channel: z.enum(["", "whatsapp", "phone"]).default(""),
  note: z.string().default(""),
  doneDaysFromToday: z.number().int().lte(0).nullable().optional(),
  doneTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
});

export const demoAssessmentSchema = z.object({
  key: z.string().min(1),
  appointmentKey: z.string().min(1),
  clientKey: z.string().min(1),
  testName: z.string().min(1),
  resultSummary: z.string(),
  reportText: z.string(),
  sampleFileName: z.string().nullable().optional(),
  displayFileName: z.string().nullable().optional(),
  fileContentType: z.string().nullable().optional(),
});

export const demoPayoutSchema = z.object({
  key: z.string().min(1),
  specialistKey: z.string().min(1),
  amount: z.string(),
  method: z.enum(["cash", "vodafone_cash", "instapay"]),
  daysFromToday: z.number().int().lte(0),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  periodFromDays: z.number().int().lte(0),
  periodToDays: z.number().int().lte(0),
  note: z.string().default(""),
  voidReason: z.string().optional(),
});

export const demoAuditSchema = z.object({
  daysFromToday: z.number().int().lte(0),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  actorLabel: z.string(),
  action: z.string(),
  entity: z.string(),
  entityKey: z.string().nullable().optional(),
  summary: z.record(z.string(), z.unknown()).default({}),
});

export const demoSettingsSchema = z.object({
  center_name: z.string().min(1),
  center_phone: z.string().min(1),
  followup_delay_days: z.string().regex(/^\d+$/),
  whatsapp_template: z.string().min(1),
});

export const demoDatasetSchema = z.object({
  specialists: z.array(demoSpecialistSchema),
  services: z.array(demoServiceSchema),
  clients: z.array(demoClientSchema),
  appointments: z.array(demoAppointmentSchema),
  payments: z.array(demoPaymentSchema),
  followups: z.array(demoFollowupSchema),
  assessments: z.array(demoAssessmentSchema),
  payouts: z.array(demoPayoutSchema),
  audit: z.array(demoAuditSchema),
  settings: demoSettingsSchema,
});

export type DemoDataset = z.infer<typeof demoDatasetSchema>;
export type DemoSpecialist = z.infer<typeof demoSpecialistSchema>;
export type DemoService = z.infer<typeof demoServiceSchema>;
export type DemoClient = z.infer<typeof demoClientSchema>;
export type DemoAppointment = z.infer<typeof demoAppointmentSchema>;
export type DemoPayment = z.infer<typeof demoPaymentSchema>;
export type DemoFollowup = z.infer<typeof demoFollowupSchema>;
export type DemoAssessment = z.infer<typeof demoAssessmentSchema>;
export type DemoPayout = z.infer<typeof demoPayoutSchema>;
export type DemoAudit = z.infer<typeof demoAuditSchema>;
export type DemoSettings = z.infer<typeof demoSettingsSchema>;

/** Resolve a Cairo calendar date string relative to `anchorToday` (YYYY-MM-DD). */
export function resolveRelativeCairoDate(anchorToday: string, daysFromToday: number): string {
  return addDaysToDateString(anchorToday, daysFromToday);
}

/** Resolve a Cairo local date+time relative to `anchorToday` into a UTC Date. */
export function resolveRelativeCairoInstant(
  anchorToday: string,
  daysFromToday: number,
  time: string,
): Date {
  const dateStr = addDaysToDateString(anchorToday, daysFromToday);
  return cairoLocalToInstant(dateStr, time);
}

/** Resolve Saturday-start week string for `weekOffset` (0 = this week, -1 = last week). */
export function resolveRelativeWeekStart(anchorToday: string, weekOffset: number): string {
  const thisWeekStart = cairoWeekStartSaturday(cairoLocalToInstant(anchorToday, "12:00"));
  return addDaysToDateString(thisWeekStart, weekOffset * 7);
}
