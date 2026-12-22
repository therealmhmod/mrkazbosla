import { customType, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { sessions } from "./billing";
import { clients } from "./core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const assessmentReports = pgTable("assessment_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id")
    .notNull()
    .unique()
    .references(() => sessions.id, { onDelete: "restrict" }),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "restrict" }),
  testName: text("test_name").notNull().default(""),
  resultSummary: text("result_summary").notNull().default(""),
  reportText: text("report_text").notNull().default(""),
  fileKey: text("file_key"),
  fileName: text("file_name"),
  fileContentType: text("file_content_type"),
  fileSize: integer("file_size"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Binary storage for private assessment report files (Neon Postgres bytea).
 * Kept in a separate table so normal list/profile queries never read file bytes.
 */
export const assessmentFiles = pgTable("assessment_files", {
  id: uuid("id").primaryKey().defaultRandom(),
  fileKey: text("file_key").notNull().unique(),
  reportId: uuid("report_id").references(() => assessmentReports.id, { onDelete: "set null" }),
  originalName: text("original_name").notNull(),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  sha256: text("sha256").notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AssessmentReportRow = typeof assessmentReports.$inferSelect;
export type AssessmentFileRow = typeof assessmentFiles.$inferSelect;
