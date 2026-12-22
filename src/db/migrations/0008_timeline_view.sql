-- Custom SQL migration: unified client timeline events (Stage 5).
-- event_type values: registration, attended, no_show, cancelled, scheduled,
-- rescheduled, assessment, payment, refund, followup.
CREATE OR REPLACE VIEW client_timeline_events AS
SELECT
  c.id AS client_id,
  c.created_at AS event_at,
  'registration'::text AS event_type,
  NULL::uuid AS specialist_id,
  NULL::uuid AS appointment_id,
  NULL::uuid AS session_id,
  NULL::uuid AS payment_id,
  NULL::uuid AS followup_id,
  ''::text AS label,
  NULL::numeric AS amount
FROM clients c

UNION ALL

SELECT
  s.client_id,
  s.attended_at,
  'attended',
  s.specialist_id,
  s.appointment_id,
  s.id,
  NULL,
  NULL,
  sv.name,
  s.snapshot_final_price
FROM sessions s
JOIN services sv ON sv.id = s.service_id
WHERE s.undone_at IS NULL

UNION ALL

SELECT
  a.client_id,
  a.starts_at,
  a.status,
  a.specialist_id,
  a.id,
  NULL,
  NULL,
  NULL,
  sv.name,
  NULL
FROM appointments a
JOIN services sv ON sv.id = a.service_id
WHERE a.status <> 'attended'

UNION ALL

SELECT
  ar.client_id,
  s.attended_at,
  'assessment',
  s.specialist_id,
  s.appointment_id,
  s.id,
  NULL,
  NULL,
  ar.test_name,
  NULL
FROM assessment_reports ar
JOIN sessions s ON s.id = ar.session_id

UNION ALL

SELECT
  p.client_id,
  p.paid_at,
  CASE WHEN p.kind = 'refund' THEN 'refund' ELSE 'payment' END,
  p.restricted_specialist_id,
  NULL,
  NULL,
  p.id,
  NULL,
  p.kind,
  p.amount
FROM payments p

UNION ALL

SELECT
  f.client_id,
  f.done_at,
  'followup',
  s.specialist_id,
  NULL,
  f.source_session_id,
  NULL,
  f.id,
  f.status,
  NULL
FROM followups f
LEFT JOIN sessions s ON s.id = f.source_session_id
WHERE f.done_at IS NOT NULL;
