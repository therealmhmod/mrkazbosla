import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { appointments } from "./appointments";
import { clients, services, specialists } from "./core";

// Money columns: numeric(12,2) EGP, converted via src/lib/money.ts (piasters).

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    appointmentId: uuid("appointment_id")
      .notNull()
      .references(() => appointments.id, { onDelete: "restrict" }),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    specialistId: uuid("specialist_id")
      .notNull()
      .references(() => specialists.id, { onDelete: "restrict" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "restrict" }),
    snapshotPrice: numeric("snapshot_price", { precision: 12, scale: 2 }).notNull(),
    snapshotDiscount: numeric("snapshot_discount", { precision: 12, scale: 2 }).notNull(),
    snapshotFinalPrice: numeric("snapshot_final_price", { precision: 12, scale: 2 }).notNull(),
    snapshotSpecialistShare: numeric("snapshot_specialist_share", { precision: 12, scale: 2 }).notNull(),
    snapshotCenterShare: numeric("snapshot_center_share", { precision: 12, scale: 2 }).notNull(),
    attendedAt: timestamp("attended_at", { withTimezone: true }).notNull().defaultNow(),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // One ACTIVE session per appointment; enforced by a partial unique index
    // in custom migration 0005 (undone sessions keep the appointment_id).
    index("sessions_appointment_idx").on(table.appointmentId),
    index("sessions_client_attended_idx").on(table.clientId, table.attendedAt),
    index("sessions_specialist_attended_idx").on(table.specialistId, table.attendedAt),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    method: text("method").notNull(),
    kind: text("kind").notNull().default("deposit"),
    restrictedSpecialistId: uuid("restricted_specialist_id").references(
      () => specialists.id,
      { onDelete: "restrict" },
    ),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
    note: text("note").notNull().default(""),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: text("voided_by"),
    voidReason: text("void_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("payments_client_paid_idx").on(table.clientId, table.paidAt),
    check("payments_amount_positive", sql`${table.amount} > 0`),
    check(
      "payments_method_valid",
      sql`${table.method} IN ('cash', 'vodafone_cash', 'instapay')`,
    ),
    check(
      "payments_kind_valid",
      sql`${table.kind} IN ('deposit', 'session_payment', 'refund')`,
    ),
  ],
);

/**
 * Append-only ledger (trigger in custom migration 0005 blocks UPDATE/DELETE).
 * amount is signed EGP. fund_specialist_id is the money pool this entry draws
 * from / adds to: NULL = general pool, otherwise the pool restricted to that
 * specialist — this is how restricted deposits are honored during allocation.
 */
export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    seq: bigint("seq", { mode: "number" }).generatedAlwaysAsIdentity().notNull(),
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    entryType: text("entry_type").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    fundSpecialistId: uuid("fund_specialist_id").references(() => specialists.id, {
      onDelete: "restrict",
    }),
    refPaymentId: uuid("ref_payment_id").references(() => payments.id, {
      onDelete: "restrict",
    }),
    refSessionId: uuid("ref_session_id").references(() => sessions.id, {
      onDelete: "restrict",
    }),
    reversalOfId: uuid("reversal_of_id").references(
      (): import("drizzle-orm/pg-core").AnyPgColumn => ledgerEntries.id,
      { onDelete: "restrict" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ledger_client_seq_idx").on(table.clientId, table.seq),
    index("ledger_session_idx").on(table.refSessionId),
    check(
      "ledger_entry_type_valid",
      sql`${table.entryType} IN ('payment', 'session_charge', 'refund', 'reversal')`,
    ),
  ],
);

export const followups = pgTable(
  "followups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    sourceSessionId: uuid("source_session_id").references(() => sessions.id, {
      onDelete: "set null",
    }),
    weekStart: date("week_start").notNull(),
    dueDate: date("due_date").notNull(),
    status: text("status").notNull().default("pending"),
    channel: text("channel").notNull().default(""),
    note: text("note").notNull().default(""),
    doneBy: text("done_by"),
    doneAt: timestamp("done_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("followups_client_week_unique").on(table.clientId, table.weekStart),
    index("followups_week_start_idx").on(table.weekStart),
    check(
      "followups_status_valid",
      sql`${table.status} IN ('pending', 'done', 'no_answer', 'postponed')`,
    ),
  ],
);

// client_balances / client_fund_balances are database views created by
// custom migration 0005 (not modeled as pgViews here — drizzle-kit generate
// misbehaves on .existing() views in this setup; queries use raw SQL).

export const specialistPayouts = pgTable(
  "specialist_payouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    specialistId: uuid("specialist_id")
      .notNull()
      .references(() => specialists.id, { onDelete: "restrict" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    method: text("method").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
    periodFrom: date("period_from"),
    periodTo: date("period_to"),
    note: text("note").notNull().default(""),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: text("voided_by"),
    voidReason: text("void_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("specialist_payouts_specialist_paid_idx").on(table.specialistId, table.paidAt),
    check("specialist_payouts_amount_positive", sql`${table.amount} > 0`),
    check(
      "specialist_payouts_method_valid",
      sql`${table.method} IN ('cash', 'vodafone_cash', 'instapay')`,
    ),
  ],
);

export type SpecialistPayoutRow = typeof specialistPayouts.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type PaymentRow = typeof payments.$inferSelect;
export type LedgerEntryRow = typeof ledgerEntries.$inferSelect;
export type FollowupRow = typeof followups.$inferSelect;
