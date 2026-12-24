-- Stage A2: Lifecycle columns (archive metadata, soft-delete trash, client anonymization,
-- payment/payout voiding) and partial indexes keeping active queries fast.

ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS archived_by text,
  ADD COLUMN IF NOT EXISTS archive_reason text,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by text,
  ADD COLUMN IF NOT EXISTS delete_reason text,
  ADD COLUMN IF NOT EXISTS anonymized_at timestamptz;
--> statement-breakpoint
ALTER TABLE specialists
  ADD COLUMN IF NOT EXISTS archived_by text,
  ADD COLUMN IF NOT EXISTS archive_reason text,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by text,
  ADD COLUMN IF NOT EXISTS delete_reason text;
--> statement-breakpoint
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS archived_by text,
  ADD COLUMN IF NOT EXISTS archive_reason text,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by text,
  ADD COLUMN IF NOT EXISTS delete_reason text;
--> statement-breakpoint
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS voided_at timestamptz,
  ADD COLUMN IF NOT EXISTS voided_by text,
  ADD COLUMN IF NOT EXISTS void_reason text;
--> statement-breakpoint
ALTER TABLE specialist_payouts
  ADD COLUMN IF NOT EXISTS voided_at timestamptz,
  ADD COLUMN IF NOT EXISTS voided_by text,
  ADD COLUMN IF NOT EXISTS void_reason text;
--> statement-breakpoint
DROP INDEX IF EXISTS clients_full_name_norm_trgm_idx;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS clients_full_name_norm_trgm_idx
  ON clients USING gin (full_name_normalized gin_trgm_ops)
  WHERE archived_at IS NULL AND deleted_at IS NULL AND anonymized_at IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS clients_lifecycle_idx
  ON clients (archived_at, deleted_at, anonymized_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS specialists_lifecycle_idx
  ON specialists (archived_at, deleted_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS services_lifecycle_idx
  ON services (archived_at, deleted_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS payments_voided_at_idx
  ON payments (voided_at)
  WHERE voided_at IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS specialist_payouts_voided_at_idx
  ON specialist_payouts (specialist_id, voided_at)
  WHERE voided_at IS NULL;
