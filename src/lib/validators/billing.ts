import { z } from "zod";

import { ar } from "@/lib/i18n/ar";
import { moneyStringSchema, uuidSchema } from "@/lib/validators/core";

export const paymentMethodSchema = z.enum(["cash", "vodafone_cash", "instapay"], {
  message: ar.validation.required,
});

export const recordPaymentSchema = z.object({
  clientId: uuidSchema,
  amount: moneyStringSchema,
  method: paymentMethodSchema,
  kind: z.enum(["deposit", "session_payment", "refund"]).default("deposit"),
  restrictedSpecialistId: uuidSchema.nullable().optional(),
  note: z.string().trim().max(500).default(""),
});

export const markAttendedSchema = z.object({
  appointmentId: uuidSchema,
  discountOverride: moneyStringSchema.nullable().optional(),
  payNowAmount: moneyStringSchema.default("0"),
  payMethod: paymentMethodSchema.nullable().optional(),
  assessment: z
    .object({
      testName: z.string().trim().min(1).max(200),
      resultSummary: z.string().trim().max(5000).default(""),
      reportText: z.string().trim().max(10000).default(""),
      file: z
        .object({
          key: z.string().min(1).max(300),
          fileName: z.string().min(1).max(200),
          contentType: z.enum(["application/pdf", "image/jpeg", "image/png"]),
          size: z.number().int().min(1).max(10 * 1024 * 1024),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
});

export const appointmentIdSchema = z.object({
  appointmentId: uuidSchema,
});

export const cancelAppointmentSqlSchema = z.object({
  appointmentId: uuidSchema,
  reason: z.string().trim().max(120).default(""),
});

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
export type MarkAttendedInput = z.infer<typeof markAttendedSchema>;
