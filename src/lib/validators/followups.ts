import { z } from "zod";

import { uuidSchema } from "@/lib/validators/core";

export const updateFollowupSchema = z.object({
  id: uuidSchema,
  status: z.enum(["pending", "done", "no_answer", "postponed"]).optional(),
  note: z.string().trim().max(2000).optional(),
  channel: z.enum(["call", "whatsapp", ""]).optional(),
});

export const saveSettingsSchema = z.object({
  whatsappTemplate: z.string().trim().min(1).max(2000),
  followupDelayDays: z.coerce.number().int().min(0).max(30),
  centerPhone: z.string().trim().max(30).default(""),
});
