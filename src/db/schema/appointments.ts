import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import { clients, services, specialists } from "./core";

export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    specialistId: uuid("specialist_id")
      .notNull()
      .references(() => specialists.id, { onDelete: "restrict" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "restrict" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    status: text("status").notNull().default("scheduled"),
    rescheduledFromId: uuid("rescheduled_from_id").references(
      (): import("drizzle-orm/pg-core").AnyPgColumn => appointments.id,
      { onDelete: "set null" },
    ),
    recurrenceGroupId: uuid("recurrence_group_id"),
    notes: text("notes").notNull().default(""),
    cancelReason: text("cancel_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("appointments_specialist_start_idx").on(table.specialistId, table.startsAt),
    index("appointments_client_start_idx").on(table.clientId, table.startsAt),
    index("appointments_recurrence_group_idx").on(table.recurrenceGroupId),
    check(
      "appointments_ends_after_starts",
      sql`${table.endsAt} > ${table.startsAt}`,
    ),
    check(
      "appointments_status_valid",
      sql`${table.status} IN ('scheduled', 'attended', 'no_show', 'cancelled', 'rescheduled')`,
    ),
  ],
);

export type AppointmentRow = typeof appointments.$inferSelect;
