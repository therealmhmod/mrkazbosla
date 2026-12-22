import { integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { sessions } from "./billing";
import { clients } from "./core";

export const assessmentReports = pgTable(
  "assessment_reports",
  {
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
  },
);

export type AssessmentReportRow = typeof assessmentReports.$inferSelect;
