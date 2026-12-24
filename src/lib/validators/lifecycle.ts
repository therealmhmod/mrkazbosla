import { z } from "zod";

const uuid = z.string().uuid();
const optionalReason = z.string().trim().max(500).default("");
const requiredReason = z.string().trim().min(2).max(500);

export const lifecycleViewSchema = z.enum(["active", "archived", "trash", "all"]).default("active");
export type LifecycleView = z.infer<typeof lifecycleViewSchema>;

export const entityPreviewSchema = z.object({
  id: uuid,
});

export const archiveClientSchema = z.object({
  id: uuid,
  reason: optionalReason,
  cancelFuture: z.boolean().default(false),
});

export const trashClientSchema = z.object({
  id: uuid,
  reason: optionalReason,
  cancelFuture: z.boolean().default(false),
});

export const restoreEntitySchema = z.object({
  id: uuid,
});

export const purgeClientSchema = z.object({
  id: uuid,
  confirmation: z.string().trim().min(1).max(200),
});

export const archiveSpecialistSchema = z.object({
  id: uuid,
  reason: optionalReason,
  cancelFuture: z.boolean().default(false),
});

export const trashSpecialistSchema = z.object({
  id: uuid,
  reason: optionalReason,
  cancelFuture: z.boolean().default(false),
});

export const purgeSpecialistSchema = z.object({
  id: uuid,
  confirmation: z.string().trim().min(1).max(200),
});

export const archiveServiceSchema = z.object({
  id: uuid,
  reason: optionalReason,
  cancelFuture: z.boolean().default(false),
});

export const trashServiceSchema = z.object({
  id: uuid,
  reason: optionalReason,
  cancelFuture: z.boolean().default(false),
});

export const purgeServiceSchema = z.object({
  id: uuid,
  confirmation: z.string().trim().min(1).max(200),
});

export const bulkLifecycleSchema = z.object({
  entity: z.enum(["client", "specialist", "service"]),
  operation: z.enum(["archive", "trash", "restore"]),
  ids: z.array(uuid).min(1).max(100),
  reason: optionalReason,
  cancelFuture: z.boolean().default(false),
});

export const voidPaymentSchema = z.object({
  id: uuid,
  reason: requiredReason,
});

export const voidPayoutSchema = z.object({
  id: uuid,
  reason: requiredReason,
});

export const deleteAppointmentSchema = z.object({
  id: uuid,
  scope: z.enum(["single", "following", "all"]).default("single"),
});

export const deleteSimpleEntitySchema = z.object({
  id: uuid,
});
