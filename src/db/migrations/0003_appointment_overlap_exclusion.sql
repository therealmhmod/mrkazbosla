-- Custom SQL migration: no overlapping active appointments per specialist.
-- Cancelled/rescheduled rows are superseded and do not block new bookings.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE appointments
  ADD CONSTRAINT appointments_specialist_no_overlap
  EXCLUDE USING gist (
    specialist_id WITH =,
    tstzrange(starts_at, ends_at) WITH &&
  ) WHERE (status IN ('scheduled', 'attended', 'no_show'));
