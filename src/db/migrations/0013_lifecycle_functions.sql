-- Stage A2: Atomic PL/pgSQL functions for Archive, Trash, Restore, Purge/Anonymize,
-- Void Payment/Payout, and Delete Appointment. Ledger remains strictly append-only.

CREATE OR REPLACE FUNCTION archive_client(
  p_client_id uuid,
  p_actor text,
  p_reason text DEFAULT '',
  p_cancel_future boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_client clients%ROWTYPE;
  v_cancelled int := 0;
BEGIN
  SELECT * INTO v_client FROM clients WHERE id = p_client_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'client not found: %', p_client_id;
  END IF;
  IF v_client.anonymized_at IS NOT NULL THEN
    RAISE EXCEPTION 'client already anonymized';
  END IF;

  IF p_cancel_future THEN
    UPDATE appointments
       SET status = 'cancelled',
           cancel_reason = COALESCE(NULLIF(trim(p_reason), ''), 'أرشفة العميل'),
           updated_at = now()
     WHERE client_id = p_client_id
       AND status = 'scheduled'
       AND starts_at >= now();
    GET DIAGNOSTICS v_cancelled = ROW_COUNT;
  END IF;

  UPDATE clients
     SET archived_at = COALESCE(archived_at, now()),
         archived_by = p_actor,
         archive_reason = NULLIF(trim(p_reason), ''),
         status = 'inactive',
         updated_at = now()
   WHERE id = p_client_id;

  RETURN jsonb_build_object('cancelledFuture', v_cancelled);
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION trash_client(
  p_client_id uuid,
  p_actor text,
  p_reason text DEFAULT '',
  p_cancel_future boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_client clients%ROWTYPE;
  v_cancelled int := 0;
BEGIN
  SELECT * INTO v_client FROM clients WHERE id = p_client_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'client not found: %', p_client_id;
  END IF;
  IF v_client.anonymized_at IS NOT NULL THEN
    RAISE EXCEPTION 'client already anonymized';
  END IF;

  IF p_cancel_future THEN
    UPDATE appointments
       SET status = 'cancelled',
           cancel_reason = COALESCE(NULLIF(trim(p_reason), ''), 'حذف العميل'),
           updated_at = now()
     WHERE client_id = p_client_id
       AND status = 'scheduled'
       AND starts_at >= now();
    GET DIAGNOSTICS v_cancelled = ROW_COUNT;
  END IF;

  UPDATE clients
     SET deleted_at = COALESCE(deleted_at, now()),
         deleted_by = p_actor,
         delete_reason = NULLIF(trim(p_reason), ''),
         archived_at = COALESCE(archived_at, now()),
         status = 'inactive',
         updated_at = now()
   WHERE id = p_client_id;

  RETURN jsonb_build_object('cancelledFuture', v_cancelled);
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION restore_client(p_client_id uuid) RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_client clients%ROWTYPE;
BEGIN
  SELECT * INTO v_client FROM clients WHERE id = p_client_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'client not found: %', p_client_id;
  END IF;
  IF v_client.anonymized_at IS NOT NULL THEN
    RAISE EXCEPTION 'cannot restore anonymized client';
  END IF;

  UPDATE clients
     SET archived_at = NULL,
         archived_by = NULL,
         archive_reason = NULL,
         deleted_at = NULL,
         deleted_by = NULL,
         delete_reason = NULL,
         status = 'active',
         updated_at = now()
   WHERE id = p_client_id;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION purge_or_anonymize_client(
  p_client_id uuid,
  p_actor text
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_client clients%ROWTYPE;
  v_has_history boolean := false;
  v_files_deleted int := 0;
  v_reports_wiped int := 0;
  v_short_id text;
BEGIN
  SELECT * INTO v_client FROM clients WHERE id = p_client_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'client not found: %', p_client_id;
  END IF;
  IF v_client.deleted_at IS NULL THEN
    RAISE EXCEPTION 'client must be in trash before permanent delete';
  END IF;
  IF v_client.anonymized_at IS NOT NULL THEN
    RAISE EXCEPTION 'client already anonymized';
  END IF;

  v_has_history :=
    EXISTS (SELECT 1 FROM appointments WHERE client_id = p_client_id)
    OR EXISTS (SELECT 1 FROM sessions WHERE client_id = p_client_id)
    OR EXISTS (SELECT 1 FROM payments WHERE client_id = p_client_id)
    OR EXISTS (SELECT 1 FROM ledger_entries WHERE client_id = p_client_id)
    OR EXISTS (SELECT 1 FROM assessment_reports WHERE client_id = p_client_id);

  IF NOT v_has_history THEN
    DELETE FROM followups WHERE client_id = p_client_id;
    DELETE FROM client_relations WHERE client_id = p_client_id OR related_client_id = p_client_id;
    DELETE FROM client_specialist_links WHERE client_id = p_client_id;
    DELETE FROM clients WHERE id = p_client_id;
    RETURN jsonb_build_object('mode', 'purged', 'filesDeleted', 0, 'reportsWiped', 0);
  END IF;

  -- Client has financial/appointment history: anonymize all PII in place,
  -- leaving sessions, payments, and append-only ledger_entries untouched.
  v_short_id := left(p_client_id::text, 8);

  DELETE FROM assessment_files af
   USING assessment_reports ar
   WHERE ar.client_id = p_client_id
     AND (af.report_id = ar.id OR af.file_key = ar.file_key);
  GET DIAGNOSTICS v_files_deleted = ROW_COUNT;

  UPDATE assessment_reports
     SET test_name = 'محذوف',
         result_summary = '',
         report_text = '',
         file_key = NULL,
         file_name = NULL,
         file_content_type = NULL,
         file_size = NULL,
         updated_at = now()
   WHERE client_id = p_client_id;
  GET DIAGNOSTICS v_reports_wiped = ROW_COUNT;

  UPDATE followups
     SET note = '',
         updated_at = now()
   WHERE client_id = p_client_id;

  UPDATE appointments
     SET notes = '',
         cancel_reason = NULL,
         updated_at = now()
   WHERE client_id = p_client_id;

  DELETE FROM client_relations
   WHERE client_id = p_client_id OR related_client_id = p_client_id;

  UPDATE audit_log
     SET summary = jsonb_build_object('anonymized', true)
   WHERE entity = 'client' AND entity_id = p_client_id::text;

  UPDATE clients
     SET full_name = 'عميل محذوف #' || v_short_id,
         phone = '00000000000',
         second_phone = NULL,
         whatsapp_phone = NULL,
         date_of_birth = NULL,
         guardian_name = NULL,
         guardian_relation = NULL,
         guardian_phone = NULL,
         guardian_second_phone = NULL,
         case_summary = '',
         referral_source = NULL,
         discount_reason = NULL,
         archive_reason = NULL,
         delete_reason = NULL,
         deleted_by = p_actor,
         anonymized_at = now(),
         updated_at = now()
   WHERE id = p_client_id;

  RETURN jsonb_build_object(
    'mode', 'anonymized',
    'filesDeleted', v_files_deleted,
    'reportsWiped', v_reports_wiped
  );
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION archive_specialist(
  p_specialist_id uuid,
  p_actor text,
  p_reason text DEFAULT '',
  p_cancel_future boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_cancelled int := 0;
BEGIN
  PERFORM 1 FROM specialists WHERE id = p_specialist_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'specialist not found: %', p_specialist_id;
  END IF;

  IF p_cancel_future THEN
    UPDATE appointments
       SET status = 'cancelled',
           cancel_reason = COALESCE(NULLIF(trim(p_reason), ''), 'أرشفة الأخصائي'),
           updated_at = now()
     WHERE specialist_id = p_specialist_id
       AND status = 'scheduled'
       AND starts_at >= now();
    GET DIAGNOSTICS v_cancelled = ROW_COUNT;
  END IF;

  UPDATE specialists
     SET archived_at = COALESCE(archived_at, now()),
         archived_by = p_actor,
         archive_reason = NULLIF(trim(p_reason), ''),
         active = false,
         updated_at = now()
   WHERE id = p_specialist_id;

  RETURN jsonb_build_object('cancelledFuture', v_cancelled);
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION trash_specialist(
  p_specialist_id uuid,
  p_actor text,
  p_reason text DEFAULT '',
  p_cancel_future boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_cancelled int := 0;
BEGIN
  PERFORM 1 FROM specialists WHERE id = p_specialist_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'specialist not found: %', p_specialist_id;
  END IF;

  IF p_cancel_future THEN
    UPDATE appointments
       SET status = 'cancelled',
           cancel_reason = COALESCE(NULLIF(trim(p_reason), ''), 'حذف الأخصائي'),
           updated_at = now()
     WHERE specialist_id = p_specialist_id
       AND status = 'scheduled'
       AND starts_at >= now();
    GET DIAGNOSTICS v_cancelled = ROW_COUNT;
  END IF;

  UPDATE specialists
     SET deleted_at = COALESCE(deleted_at, now()),
         deleted_by = p_actor,
         delete_reason = NULLIF(trim(p_reason), ''),
         archived_at = COALESCE(archived_at, now()),
         active = false,
         updated_at = now()
   WHERE id = p_specialist_id;

  RETURN jsonb_build_object('cancelledFuture', v_cancelled);
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION restore_specialist(p_specialist_id uuid) RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM 1 FROM specialists WHERE id = p_specialist_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'specialist not found: %', p_specialist_id;
  END IF;

  UPDATE specialists
     SET archived_at = NULL,
         archived_by = NULL,
         archive_reason = NULL,
         deleted_at = NULL,
         deleted_by = NULL,
         delete_reason = NULL,
         active = true,
         updated_at = now()
   WHERE id = p_specialist_id;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION purge_specialist(p_specialist_id uuid) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_spec specialists%ROWTYPE;
  v_has_history boolean := false;
BEGIN
  SELECT * INTO v_spec FROM specialists WHERE id = p_specialist_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'specialist not found: %', p_specialist_id;
  END IF;
  IF v_spec.deleted_at IS NULL THEN
    RAISE EXCEPTION 'specialist must be in trash before permanent delete';
  END IF;

  v_has_history :=
    EXISTS (SELECT 1 FROM appointments WHERE specialist_id = p_specialist_id)
    OR EXISTS (SELECT 1 FROM sessions WHERE specialist_id = p_specialist_id)
    OR EXISTS (SELECT 1 FROM specialist_payouts WHERE specialist_id = p_specialist_id)
    OR EXISTS (SELECT 1 FROM payments WHERE restricted_specialist_id = p_specialist_id)
    OR EXISTS (SELECT 1 FROM ledger_entries WHERE fund_specialist_id = p_specialist_id);

  IF v_has_history THEN
    RAISE EXCEPTION 'specialist has financial or appointment history and cannot be permanently deleted';
  END IF;

  DELETE FROM specialist_hours WHERE specialist_id = p_specialist_id;
  DELETE FROM specialist_services WHERE specialist_id = p_specialist_id;
  DELETE FROM client_specialist_links WHERE specialist_id = p_specialist_id;
  DELETE FROM specialists WHERE id = p_specialist_id;
  RETURN jsonb_build_object('mode', 'purged');
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION archive_service(
  p_service_id uuid,
  p_actor text,
  p_reason text DEFAULT ''
) RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM 1 FROM services WHERE id = p_service_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'service not found: %', p_service_id;
  END IF;

  UPDATE services
     SET archived_at = COALESCE(archived_at, now()),
         archived_by = p_actor,
         archive_reason = NULLIF(trim(p_reason), ''),
         active = false,
         updated_at = now()
   WHERE id = p_service_id;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION trash_service(
  p_service_id uuid,
  p_actor text,
  p_reason text DEFAULT ''
) RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM 1 FROM services WHERE id = p_service_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'service not found: %', p_service_id;
  END IF;

  UPDATE services
     SET deleted_at = COALESCE(deleted_at, now()),
         deleted_by = p_actor,
         delete_reason = NULLIF(trim(p_reason), ''),
         archived_at = COALESCE(archived_at, now()),
         active = false,
         updated_at = now()
   WHERE id = p_service_id;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION restore_service(p_service_id uuid) RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM 1 FROM services WHERE id = p_service_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'service not found: %', p_service_id;
  END IF;

  UPDATE services
     SET archived_at = NULL,
         archived_by = NULL,
         archive_reason = NULL,
         deleted_at = NULL,
         deleted_by = NULL,
         delete_reason = NULL,
         active = true,
         updated_at = now()
   WHERE id = p_service_id;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION purge_service(p_service_id uuid) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_svc services%ROWTYPE;
  v_has_history boolean := false;
BEGIN
  SELECT * INTO v_svc FROM services WHERE id = p_service_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'service not found: %', p_service_id;
  END IF;
  IF v_svc.deleted_at IS NULL THEN
    RAISE EXCEPTION 'service must be in trash before permanent delete';
  END IF;

  v_has_history :=
    EXISTS (SELECT 1 FROM appointments WHERE service_id = p_service_id)
    OR EXISTS (SELECT 1 FROM sessions WHERE service_id = p_service_id);

  IF v_has_history THEN
    RAISE EXCEPTION 'service has appointment or session history and cannot be permanently deleted';
  END IF;

  DELETE FROM specialist_services WHERE service_id = p_service_id;
  DELETE FROM services WHERE id = p_service_id;
  RETURN jsonb_build_object('mode', 'purged');
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION void_payment(
  p_payment_id uuid,
  p_actor text,
  p_reason text
) RETURNS uuid
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_pay payments%ROWTYPE;
  v_orig ledger_entries%ROWTYPE;
  v_rev_id uuid;
BEGIN
  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'void reason is required';
  END IF;

  SELECT * INTO v_pay FROM payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'payment not found: %', p_payment_id;
  END IF;
  IF v_pay.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'payment already voided';
  END IF;

  SELECT * INTO v_orig
    FROM ledger_entries
   WHERE ref_payment_id = p_payment_id
     AND entry_type IN ('payment', 'refund')
   ORDER BY seq ASC
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'original ledger entry not found for payment';
  END IF;

  UPDATE payments
     SET voided_at = now(),
         voided_by = p_actor,
         void_reason = trim(p_reason)
   WHERE id = p_payment_id;

  INSERT INTO ledger_entries (
    client_id, entry_type, amount, fund_specialist_id, ref_payment_id, reversal_of_id
  ) VALUES (
    v_orig.client_id, 'reversal', -v_orig.amount, v_orig.fund_specialist_id, p_payment_id, v_orig.id
  )
  RETURNING id INTO v_rev_id;

  RETURN v_rev_id;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION void_payout(
  p_payout_id uuid,
  p_actor text,
  p_reason text
) RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_po specialist_payouts%ROWTYPE;
BEGIN
  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'void reason is required';
  END IF;

  SELECT * INTO v_po FROM specialist_payouts WHERE id = p_payout_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'payout not found: %', p_payout_id;
  END IF;
  IF v_po.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'payout already voided';
  END IF;

  UPDATE specialist_payouts
     SET voided_at = now(),
         voided_by = p_actor,
         void_reason = trim(p_reason)
   WHERE id = p_payout_id;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION delete_appointment(
  p_appointment_id uuid,
  p_scope text DEFAULT 'single'
) RETURNS int
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_appt appointments%ROWTYPE;
  v_target_ids uuid[];
  v_deleted int := 0;
BEGIN
  IF p_scope NOT IN ('single', 'following', 'all') THEN
    RAISE EXCEPTION 'invalid delete scope: %', p_scope;
  END IF;

  SELECT * INTO v_appt FROM appointments WHERE id = p_appointment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'appointment not found: %', p_appointment_id;
  END IF;

  IF p_scope = 'single' OR v_appt.recurrence_group_id IS NULL THEN
    v_target_ids := ARRAY[p_appointment_id];
  ELSIF p_scope = 'following' THEN
    SELECT array_agg(id) INTO v_target_ids
      FROM appointments
     WHERE recurrence_group_id = v_appt.recurrence_group_id
       AND starts_at >= v_appt.starts_at;
  ELSE
    SELECT array_agg(id) INTO v_target_ids
      FROM appointments
     WHERE recurrence_group_id = v_appt.recurrence_group_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM appointments
     WHERE id = ANY(v_target_ids) AND status = 'attended'
  ) OR EXISTS (
    SELECT 1 FROM sessions
     WHERE appointment_id = ANY(v_target_ids)
  ) THEN
    RAISE EXCEPTION 'cannot delete attended appointment; undo attendance first';
  END IF;

  DELETE FROM appointments WHERE id = ANY(v_target_ids);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
