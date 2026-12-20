-- Custom SQL migration: trigram search indexes for clients (name/phone).
-- Queries use ILIKE '%q%' which these GIN trigram indexes accelerate.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS clients_full_name_trgm_idx
  ON clients USING gin (full_name gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS clients_phone_trgm_idx
  ON clients USING gin (phone gin_trgm_ops);
