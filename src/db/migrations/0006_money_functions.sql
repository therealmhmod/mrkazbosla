-- Custom SQL migration: atomic money operations (PRD section 4/5.5).
-- Every function runs as a single transaction; UI code never reimplements
-- attendance. All errors raise with stable message fragments the server
-- actions map to Arabic UI messages.

CREATE OR REPLACE FUNCTION mark_attended(
  p_appointment_id uuid,
  p_discount_override numeric DEFAULT NULL,
  p_pay_now_amount numeric DEFAULT 0,
  p_pay_method text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_appt appointments%ROWTYPE;
  v_price numeric;
  v_share numeric;
  v_discount numeric;
  v_final numeric;
  v_center numeric;
  v_session_id uuid;
  v_pay_payment_id uuid;
  v_general_pool numeric;
  v_restricted_pool numeric;
  v_remaining numeric;
  v_alloc numeric;
  v_delay int := 1;
  v_delay_text text;
  v_attended_date date;
  v_week_start date;
BEGIN
  SELECT * INTO v_appt FROM appointments WHERE id = p_appointment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'appointment not found: %', p_appointment_id;
  END IF;
  IF v_appt.status <> 'scheduled' THEN
    RAISE EXCEPTION 'appointment is not scheduled (status=%)', v_appt.status;
  END IF;
  IF EXISTS (SELECT 1 FROM sessions WHERE appointment_id = p_appointment_id AND undone_at IS NULL) THEN
    RAISE EXCEPTION 'appointment already attended';
  END IF;

  SELECT price INTO v_price FROM services WHERE id = v_appt.service_id;
  SELECT specialist_share INTO v_share
    FROM specialist_services
   WHERE specialist_id = v_appt.specialist_id AND service_id = v_appt.service_id;
  IF v_share IS NULL THEN
    RAISE EXCEPTION 'specialist does not offer this service';
  END IF;

  SELECT COALESCE(p_discount_override, default_discount)
    INTO v_discount
    FROM clients WHERE id = v_appt.client_id;
  IF v_discount < 0 OR v_discount > v_price THEN
    RAISE EXCEPTION 'invalid discount';
  END IF;
  v_final := v_price - v_discount;
  v_center := v_final - v_share;

  INSERT INTO sessions (
    appointment_id, client_id, specialist_id, service_id,
    snapshot_price, snapshot_discount, snapshot_final_price,
    snapshot_specialist_share, snapshot_center_share, attended_at
  ) VALUES (
    p_appointment_id, v_appt.client_id, v_appt.specialist_id, v_appt.service_id,
    v_price, v_discount, v_final, v_share, v_center, now()
  )
  RETURNING id INTO v_session_id;

  -- Money received at the desk becomes a real payment + ledger credit next
  -- (session id already known for ref_session_id; ledger is append-only so
  -- no backfill UPDATE is possible — or needed). The charge allocation
  -- below can then use it from the general pool.
  IF p_pay_now_amount IS NOT NULL AND p_pay_now_amount > 0 THEN
    IF p_pay_method IS NULL OR p_pay_method NOT IN ('cash', 'vodafone_cash', 'instapay') THEN
      RAISE EXCEPTION 'invalid payment method';
    END IF;
    INSERT INTO payments (client_id, amount, method, kind, restricted_specialist_id, note)
    VALUES (v_appt.client_id, p_pay_now_amount, p_pay_method, 'session_payment', NULL, '')
    RETURNING id INTO v_pay_payment_id;
    INSERT INTO ledger_entries (client_id, entry_type, amount, fund_specialist_id, ref_payment_id, ref_session_id)
    VALUES (v_appt.client_id, 'payment', p_pay_now_amount, NULL, v_pay_payment_id, v_session_id);
  END IF;

  -- Allocate the charge: own-specialist restricted pool first, then the
  -- general pool, then the remainder as general-pool debt. Funds restricted
  -- to OTHER specialists are never touched.
  SELECT COALESCE(SUM(amount), 0) INTO v_general_pool
    FROM ledger_entries
   WHERE client_id = v_appt.client_id AND fund_specialist_id IS NULL;
  SELECT COALESCE(SUM(amount), 0) INTO v_restricted_pool
    FROM ledger_entries
   WHERE client_id = v_appt.client_id AND fund_specialist_id = v_appt.specialist_id;

  v_remaining := v_final;

  v_alloc := LEAST(GREATEST(v_restricted_pool, 0), v_remaining);
  IF v_alloc > 0 THEN
    INSERT INTO ledger_entries (client_id, entry_type, amount, fund_specialist_id, ref_session_id)
    VALUES (v_appt.client_id, 'session_charge', -v_alloc, v_appt.specialist_id, v_session_id);
    v_remaining := v_remaining - v_alloc;
  END IF;

  v_alloc := LEAST(GREATEST(v_general_pool, 0), v_remaining);
  IF v_alloc > 0 THEN
    INSERT INTO ledger_entries (client_id, entry_type, amount, fund_specialist_id, ref_session_id)
    VALUES (v_appt.client_id, 'session_charge', -v_alloc, NULL, v_session_id);
    v_remaining := v_remaining - v_alloc;
  END IF;

  IF v_remaining > 0 THEN
    INSERT INTO ledger_entries (client_id, entry_type, amount, fund_specialist_id, ref_session_id)
    VALUES (v_appt.client_id, 'session_charge', -v_remaining, NULL, v_session_id);
  END IF;

  UPDATE appointments SET status = 'attended', updated_at = now()
   WHERE id = p_appointment_id;

  -- Weekly follow-up (Saturday week start, Africa/Cairo) — one per client/week.
  SELECT value INTO v_delay_text FROM settings WHERE key = 'followup_delay_days';
  BEGIN
    v_delay := COALESCE(NULLIF(v_delay_text, '')::int, 1);
  EXCEPTION WHEN OTHERS THEN
    v_delay := 1;
  END;
  v_attended_date := (now() AT TIME ZONE 'Africa/Cairo')::date;
  v_week_start := v_attended_date - ((EXTRACT(DOW FROM v_attended_date)::int + 1) % 7);

  INSERT INTO followups (client_id, source_session_id, week_start, due_date, status)
  VALUES (v_appt.client_id, v_session_id, v_week_start, v_attended_date + v_delay, 'pending')
  ON CONFLICT (client_id, week_start)
  DO UPDATE SET source_session_id = EXCLUDED.source_session_id,
                due_date = EXCLUDED.due_date,
                updated_at = now();

  RETURN v_session_id;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION undo_attendance(p_appointment_id uuid) RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_appt appointments%ROWTYPE;
  v_session_id uuid;
  rec record;
BEGIN
  SELECT * INTO v_appt FROM appointments WHERE id = p_appointment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'appointment not found: %', p_appointment_id;
  END IF;
  IF v_appt.status <> 'attended' THEN
    RAISE EXCEPTION 'appointment is not attended (status=%)', v_appt.status;
  END IF;
  SELECT id INTO v_session_id FROM sessions
   WHERE appointment_id = p_appointment_id AND undone_at IS NULL;
  IF v_session_id IS NULL THEN
    RAISE EXCEPTION 'no active session for appointment';
  END IF;

  -- Reverse only the charge entries. A pay-now payment stays as received
  -- money (refund it separately through the payments UI if needed).
  FOR rec IN
    SELECT * FROM ledger_entries
     WHERE ref_session_id = v_session_id AND entry_type = 'session_charge'
     ORDER BY seq
  LOOP
    INSERT INTO ledger_entries (client_id, entry_type, amount, fund_specialist_id, ref_session_id, reversal_of_id)
    VALUES (rec.client_id, 'reversal', -rec.amount, rec.fund_specialist_id, v_session_id, rec.id);
  END LOOP;

  UPDATE sessions SET undone_at = now() WHERE id = v_session_id;
  UPDATE appointments SET status = 'scheduled', updated_at = now()
   WHERE id = p_appointment_id;
  DELETE FROM followups WHERE source_session_id = v_session_id AND status = 'pending';
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION mark_no_show(p_appointment_id uuid) RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  SELECT status INTO v_status FROM appointments WHERE id = p_appointment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'appointment not found: %', p_appointment_id;
  END IF;
  IF v_status <> 'scheduled' THEN
    RAISE EXCEPTION 'appointment is not scheduled (status=%)', v_status;
  END IF;
  UPDATE appointments SET status = 'no_show', updated_at = now()
   WHERE id = p_appointment_id;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION cancel_appointment(p_appointment_id uuid, p_reason text DEFAULT '') RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  SELECT status INTO v_status FROM appointments WHERE id = p_appointment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'appointment not found: %', p_appointment_id;
  END IF;
  IF v_status <> 'scheduled' THEN
    RAISE EXCEPTION 'appointment is not scheduled (status=%)', v_status;
  END IF;
  UPDATE appointments
     SET status = 'cancelled',
         cancel_reason = NULLIF(p_reason, ''),
         updated_at = now()
   WHERE id = p_appointment_id;
END;
$$;
