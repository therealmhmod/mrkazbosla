-- Stage R7: Arabic-normalized client search (pg_trgm GIN) + composite/partial performance indexes.

CREATE OR REPLACE FUNCTION normalize_arabic(input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
PARALLEL SAFE
AS $$
  SELECT lower(
    trim(
      regexp_replace(
        translate(
          regexp_replace(input, '[\u064B-\u065F\u0670\u0640]', '', 'g'),
          'أإآٱىة٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹',
          'اااايه01234567890123456789'
        ),
        '\s+', ' ', 'g'
      )
    )
  );
$$;
--> statement-breakpoint
ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS full_name_normalized text
  GENERATED ALWAYS AS (normalize_arabic(full_name)) STORED;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS clients_full_name_norm_trgm_idx
  ON clients USING gin (full_name_normalized gin_trgm_ops)
  WHERE archived_at IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS payments_paid_at_idx
  ON payments (paid_at DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS payments_client_paid_at_idx
  ON payments (client_id, paid_at DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sessions_client_attended_idx
  ON sessions (client_id, attended_at DESC)
  WHERE undone_at IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sessions_attended_active_idx
  ON sessions (attended_at)
  WHERE undone_at IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS appointments_client_starts_idx
  ON appointments (client_id, starts_at DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS assessment_reports_client_idx
  ON assessment_reports (client_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS audit_log_created_at_idx
  ON audit_log (created_at DESC);
