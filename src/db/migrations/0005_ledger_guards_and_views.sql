-- Custom SQL migration: append-only ledger guards, balance views, and the
-- one-active-session-per-appointment partial unique index.

-- At most one non-undone session per appointment (re-attendance after undo
-- creates a fresh row; undone rows keep history for audit).
CREATE UNIQUE INDEX IF NOT EXISTS sessions_appointment_active_unique
  ON sessions (appointment_id) WHERE undone_at IS NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION reject_ledger_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries is append-only; use reversal entries'
    USING ERRCODE = '42501';
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS ledger_entries_no_update_delete ON ledger_entries;
--> statement-breakpoint
CREATE TRIGGER ledger_entries_no_update_delete
  BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION reject_ledger_mutation();
--> statement-breakpoint
DROP TRIGGER IF EXISTS ledger_entries_no_truncate ON ledger_entries;
--> statement-breakpoint
CREATE TRIGGER ledger_entries_no_truncate
  BEFORE TRUNCATE ON ledger_entries
  FOR EACH STATEMENT EXECUTE FUNCTION reject_ledger_mutation();
--> statement-breakpoint
CREATE OR REPLACE VIEW client_balances AS
SELECT
  c.id AS client_id,
  COALESCE(SUM(le.amount), 0) AS balance
FROM clients c
LEFT JOIN ledger_entries le ON le.client_id = c.id
GROUP BY c.id;
--> statement-breakpoint
CREATE OR REPLACE VIEW client_fund_balances AS
SELECT
  client_id,
  fund_specialist_id,
  SUM(amount) AS fund_balance
FROM ledger_entries
GROUP BY client_id, fund_specialist_id;
