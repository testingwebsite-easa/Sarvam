-- SARVAM 2027 — Atomic Idempotency & Order Recovery Migration
-- Safe to run multiple times on existing SARVAM 2027 Supabase PostgreSQL databases.

-- 1. Preserve unique constraint on registration_orders.idempotency_key
-- (registration_orders_idempotency_key_key is created by idempotency_key TEXT UNIQUE)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'registration_orders'
      AND c.contype = 'u'
      AND c.conname = 'registration_orders_idempotency_key_key'
  ) THEN
    ALTER TABLE public.registration_orders
      ADD CONSTRAINT registration_orders_idempotency_key_key UNIQUE (idempotency_key);
  END IF;
END $$;

-- 2. Composite index for fast latest-payment lookup per registration_id
CREATE INDEX IF NOT EXISTS idx_payments_registration_id_id_desc
  ON public.payments (registration_id, id DESC);

-- 3. Atomic create-or-get function for registration_orders + registration_events + payments.
-- Uses INSERT ... ON CONFLICT (idempotency_key) DO NOTHING so concurrent requests never
-- trigger an unhandled 23505 error and partial multi-table writes never leave orphan orders.
CREATE OR REPLACE FUNCTION public.create_or_get_registration_order(
  p_registration_id TEXT,
  p_participant_name TEXT,
  p_email TEXT,
  p_email_normalized TEXT,
  p_phone TEXT,
  p_phone_normalized TEXT,
  p_college TEXT,
  p_department TEXT,
  p_year_of_study TEXT,
  p_total_amount NUMERIC,
  p_idempotency_key TEXT,
  p_cashfree_order_id TEXT,
  p_events JSONB
)
RETURNS TABLE (
  created BOOLEAN,
  registration_id TEXT,
  payment_status TEXT,
  registration_status TEXT
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean_key TEXT := NULLIF(BTRIM(p_idempotency_key), '');
  v_inserted_reg_id TEXT;
  v_existing_reg_id TEXT;
  v_existing_pay_status TEXT;
  v_existing_reg_status TEXT;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF v_clean_key IS NOT NULL THEN
    INSERT INTO public.registration_orders (
      registration_id,
      participant_name,
      email,
      email_normalized,
      phone,
      phone_normalized,
      college,
      department,
      year_of_study,
      total_amount,
      payment_status,
      registration_status,
      idempotency_key,
      created_at,
      updated_at
    )
    VALUES (
      p_registration_id,
      p_participant_name,
      p_email,
      p_email_normalized,
      p_phone,
      p_phone_normalized,
      p_college,
      p_department,
      p_year_of_study,
      p_total_amount,
      'PENDING',
      'PENDING',
      v_clean_key,
      v_now,
      v_now
    )
    ON CONFLICT (idempotency_key) DO NOTHING
    RETURNING registration_orders.registration_id INTO v_inserted_reg_id;
  ELSE
    INSERT INTO public.registration_orders (
      registration_id,
      participant_name,
      email,
      email_normalized,
      phone,
      phone_normalized,
      college,
      department,
      year_of_study,
      total_amount,
      payment_status,
      registration_status,
      idempotency_key,
      created_at,
      updated_at
    )
    VALUES (
      p_registration_id,
      p_participant_name,
      p_email,
      p_email_normalized,
      p_phone,
      p_phone_normalized,
      p_college,
      p_department,
      p_year_of_study,
      p_total_amount,
      'PENDING',
      'PENDING',
      NULL,
      v_now,
      v_now
    )
    RETURNING registration_orders.registration_id INTO v_inserted_reg_id;
  END IF;

  IF v_inserted_reg_id IS NOT NULL THEN
    INSERT INTO public.registration_events (
      registration_id,
      pass_code,
      event_id,
      event_name,
      event_price,
      team_details,
      status,
      created_at
    )
    SELECT
      v_inserted_reg_id,
      ev->>'passCode',
      ev->>'eventId',
      ev->>'eventName',
      COALESCE((ev->>'eventPrice')::NUMERIC, 0),
      COALESCE(ev->'teamDetails', '{}'::jsonb),
      'PENDING',
      v_now
    FROM jsonb_array_elements(COALESCE(p_events, '[]'::jsonb)) AS ev
    ON CONFLICT (registration_id, event_id) DO NOTHING;

    INSERT INTO public.payments (
      registration_id,
      cashfree_order_id,
      amount,
      currency,
      payment_status,
      created_at,
      updated_at
    )
    VALUES (
      v_inserted_reg_id,
      p_cashfree_order_id,
      p_total_amount,
      'INR',
      'PENDING',
      v_now,
      v_now
    )
    ON CONFLICT (cashfree_order_id) DO NOTHING;

    RETURN QUERY SELECT true, v_inserted_reg_id, 'PENDING'::TEXT, 'PENDING'::TEXT;
    RETURN;
  END IF;

  SELECT
    o.registration_id,
    o.payment_status,
    o.registration_status
  INTO
    v_existing_reg_id,
    v_existing_pay_status,
    v_existing_reg_status
  FROM public.registration_orders o
  WHERE o.idempotency_key = v_clean_key
  LIMIT 1;

  RETURN QUERY SELECT
    false,
    v_existing_reg_id,
    v_existing_pay_status,
    v_existing_reg_status;
END;
$$;

REVOKE ALL ON FUNCTION public.create_or_get_registration_order(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, JSONB
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_or_get_registration_order(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, JSONB
) TO service_role;

-- Reload PostgREST schema cache so the RPC is immediately discoverable
NOTIFY pgrst, 'reload schema';
