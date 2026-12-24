import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  time,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

// Money columns are numeric(12,2) EGP. Drizzle's default numeric mode returns
// strings — the app converts via src/lib/money.ts (integer piasters).

export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull(),
  secondPhone: text("second_phone"),
  whatsappPhone: text("whatsapp_phone"),
  dateOfBirth: date("date_of_birth"),
  gender: text("gender").notNull().default("male"),
  isChild: boolean("is_child").notNull().default(false),
  guardianName: text("guardian_name"),
  guardianRelation: text("guardian_relation"),
  guardianPhone: text("guardian_phone"),
  guardianSecondPhone: text("guardian_second_phone"),
  caseSummary: text("case_summary").notNull().default(""),
  referralSource: text("referral_source"),
  defaultDiscount: numeric("default_discount", { precision: 12, scale: 2 }).notNull().default("0"),
  discountReason: text("discount_reason"),
  status: text("status").notNull().default("new"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  archivedBy: text("archived_by"),
  archiveReason: text("archive_reason"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: text("deleted_by"),
  deleteReason: text("delete_reason"),
  anonymizedAt: timestamp("anonymized_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const clientRelations = pgTable(
  "client_relations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    relatedClientId: uuid("related_client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    relationType: text("relation_type").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("client_relations_pair_unique").on(table.clientId, table.relatedClientId),
    check("client_relations_not_self", sql`${table.clientId} <> ${table.relatedClientId}`),
  ],
);

export const specialists = pgTable("specialists", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  specialty: text("specialty").notNull().default(""),
  phone: text("phone"),
  email: text("email"),
  color: text("color").notNull().default("#9A7208"),
  active: boolean("active").notNull().default(true),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  archivedBy: text("archived_by"),
  archiveReason: text("archive_reason"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: text("deleted_by"),
  deleteReason: text("delete_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const services = pgTable("services", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  category: text("category").notNull().default(""),
  price: numeric("price", { precision: 12, scale: 2 }).notNull(),
  durationMinutes: integer("duration_minutes").notNull().default(60),
  isAssessment: boolean("is_assessment").notNull().default(false),
  active: boolean("active").notNull().default(true),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  archivedBy: text("archived_by"),
  archiveReason: text("archive_reason"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: text("deleted_by"),
  deleteReason: text("delete_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const specialistServices = pgTable(
  "specialist_services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    specialistId: uuid("specialist_id")
      .notNull()
      .references(() => specialists.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
    // Fixed EGP amount paid to the specialist per attended session (not a %).
    specialistShare: numeric("specialist_share", { precision: 12, scale: 2 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("specialist_services_pair_unique").on(table.specialistId, table.serviceId),
  ],
);

/**
 * Weekly working hours. day_of_week follows the JS convention in Africa/Cairo:
 * 0 = Sunday, 1 = Monday, ..., 6 = Saturday.
 */
export const specialistHours = pgTable(
  "specialist_hours",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    specialistId: uuid("specialist_id")
      .notNull()
      .references(() => specialists.id, { onDelete: "cascade" }),
    dayOfWeek: integer("day_of_week").notNull(),
    startTime: time("start_time"),
    endTime: time("end_time"),
    isDayOff: boolean("is_day_off").notNull().default(false),
  },
  (table) => [
    unique("specialist_hours_day_unique").on(table.specialistId, table.dayOfWeek),
    check("specialist_hours_dow_range", sql`${table.dayOfWeek} BETWEEN 0 AND 6`),
  ],
);

/** Explicit care periods per (client, specialist); ended_at = care ended explicitly. */
export const clientSpecialistLinks = pgTable("client_specialist_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  specialistId: uuid("specialist_id")
    .notNull()
    .references(() => specialists.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
});

export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Managed Auth user id (text, no cross-schema FK into neon_auth).
  actorId: text("actor_id"),
  actorLabel: text("actor_label"),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  // IDs/amounts/statuses only — never names, phones, or notes.
  summary: jsonb("summary").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
