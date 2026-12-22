-- Stage F2: Store private assessment report files in Neon Postgres (bytea) instead of R2.
-- Kept in a separate table so normal report/client queries never read file bytes.
CREATE TABLE IF NOT EXISTS assessment_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  file_key text NOT NULL UNIQUE,
  report_id uuid REFERENCES assessment_reports(id) ON DELETE SET NULL,
  original_name text NOT NULL,
  content_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  sha256 text NOT NULL,
  data bytea NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS assessment_files_report_id_idx
  ON assessment_files (report_id);
