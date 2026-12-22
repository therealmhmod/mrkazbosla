import { z } from "zod";

import { uuidSchema } from "@/lib/validators/core";

export const assessmentFileMetaSchema = z.object({
  key: z.string().min(1).max(300),
  fileName: z.string().min(1).max(200),
  contentType: z.enum(["application/pdf", "image/jpeg", "image/png"]),
  size: z.number().int().min(1).max(10 * 1024 * 1024),
});

export const saveAssessmentReportSchema = z.object({
  sessionId: uuidSchema,
  testName: z.string().trim().min(1).max(200),
  resultSummary: z.string().trim().max(5000).default(""),
  reportText: z.string().trim().max(10000).default(""),
  file: assessmentFileMetaSchema.nullable().optional(),
});

export const endCareSchema = z.object({
  clientId: uuidSchema,
  specialistId: uuidSchema,
});
