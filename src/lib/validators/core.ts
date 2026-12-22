import { z } from "zod";

import { ar } from "@/lib/i18n/ar";
import { parseToPiasters, type Piasters } from "@/lib/money";

export const uuidSchema = z.uuid({ message: ar.validation.required });

/** Egyptian mobile: 11 digits starting 01, spaces/dashes tolerated. */
export const egyptianPhoneSchema = z
  .string()
  .transform((value) => value.replace(/[\s-]/g, ""))
  .pipe(
    z.string().regex(/^01[0125]\d{8}$/, { message: ar.validation.phone }),
  );

export const optionalEgyptianPhoneSchema = z
  .string()
  .transform((value) => value.replace(/[\s-]/g, ""))
  .refine((value) => value === "" || /^01[0125]\d{8}$/.test(value), {
    message: ar.validation.phone,
  })
  .transform((value) => (value === "" ? null : value));

export const moneyStringSchema = z
  .string()
  .trim()
  .min(1, { message: ar.validation.required })
  .refine((value) => {
    try {
      parseToPiasters(value);
      return true;
    } catch {
      return false;
    }
  }, { message: ar.validation.moneyPositive });

export function moneyToPiasters(value: string): Piasters {
  return parseToPiasters(value);
}

const nameSchema = z.string().trim().min(2, { message: ar.validation.nameTooShort }).max(200);

export const serviceInputSchema = z.object({
  id: uuidSchema.optional(),
  name: nameSchema,
  category: z.string().trim().max(100).default(""),
  price: moneyStringSchema,
  durationMinutes: z.coerce.number().int().min(5).max(480).default(60),
  isAssessment: z.boolean().default(false),
  active: z.boolean().default(true),
});

export const specialistInputSchema = z.object({
  id: uuidSchema.optional(),
  name: nameSchema,
  specialty: z.string().trim().max(120).default(""),
  phone: optionalEgyptianPhoneSchema.default(""),
  email: z
    .string()
    .trim()
    .refine((v) => v === "" || z.email().safeParse(v).success, {
      message: ar.validation.email,
    })
    .transform((v) => (v === "" ? null : v))
    .default(""),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, { message: ar.validation.required })
    .default("#9A7208"),
  active: z.boolean().default(true),
});

export const specialistServiceRowSchema = z.object({
  serviceId: uuidSchema,
  specialistShare: moneyStringSchema,
  available: z.boolean(),
});

export const specialistServicesInputSchema = z.object({
  specialistId: uuidSchema,
  rows: z.array(specialistServiceRowSchema).max(1000),
});

export const dayHoursSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  isDayOff: z.boolean(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().default(null),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().default(null),
});

export const specialistHoursInputSchema = z.object({
  specialistId: uuidSchema,
  days: z.array(dayHoursSchema).length(7),
});

export const clientInputSchema = z
  .object({
    id: uuidSchema.optional(),
    fullName: nameSchema,
    phone: egyptianPhoneSchema,
    secondPhone: optionalEgyptianPhoneSchema.default(""),
    whatsappPhone: optionalEgyptianPhoneSchema.default(""),
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { message: ar.validation.dateInvalid })
      .nullable()
      .default(null),
    gender: z.enum(["male", "female"]).default("male"),
    isChild: z.boolean().default(false),
    guardianName: z.string().trim().max(200).nullable().default(null),
    guardianRelation: z.string().trim().max(60).nullable().default(null),
    guardianPhone: z.string().trim().max(30).nullable().default(null),
    guardianSecondPhone: z.string().trim().max(30).nullable().default(null),
    caseSummary: z.string().trim().max(5000).default(""),
    referralSource: z.string().trim().max(120).nullable().default(null),
    defaultDiscount: moneyStringSchema.default("0"),
    discountReason: z.string().trim().max(200).nullable().default(null),
    status: z.enum(["new", "active", "inactive"]).default("new"),
    related: z
      .array(
        z.object({
          clientId: uuidSchema,
          relationType: z.string().trim().max(60).default(""),
        }),
      )
      .max(20)
      .default([]),
  })
  .superRefine((data, ctx) => {
    if (data.isChild && (!data.guardianName?.trim() || !data.guardianPhone?.trim())) {
      ctx.addIssue({
        code: "custom",
        path: ["guardianName"],
        message: ar.validation.guardianRequired,
      });
    }
  });

export const idInputSchema = z.object({ id: uuidSchema });

export const setActiveInputSchema = z.object({
  id: uuidSchema,
  active: z.boolean(),
});
