-- Novux launch-readiness primitives.
-- Run this migration in Supabase before deploying the matching application code.

CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  key text PRIMARY KEY,
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  window_started_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS api_rate_limits_expires_at_idx
  ON public.api_rate_limits (expires_at);

ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.api_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.api_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_api_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
  v_window integer := GREATEST(1, LEAST(p_window_seconds, 86400));
BEGIN
  IF p_key IS NULL OR length(p_key) < 1 OR length(p_key) > 240
     OR p_limit < 1 OR p_limit > 10000 THEN
    RETURN false;
  END IF;

  INSERT INTO public.api_rate_limits (key, request_count, window_started_at, expires_at)
  VALUES (p_key, 1, now(), now() + make_interval(secs => v_window))
  ON CONFLICT (key) DO UPDATE
  SET
    request_count = CASE
      WHEN public.api_rate_limits.window_started_at + make_interval(secs => v_window) <= now()
        THEN 1
      ELSE public.api_rate_limits.request_count + 1
    END,
    window_started_at = CASE
      WHEN public.api_rate_limits.window_started_at + make_interval(secs => v_window) <= now()
        THEN now()
      ELSE public.api_rate_limits.window_started_at
    END,
    expires_at = CASE
      WHEN public.api_rate_limits.window_started_at + make_interval(secs => v_window) <= now()
        THEN now() + make_interval(secs => v_window)
      ELSE public.api_rate_limits.expires_at
    END
  RETURNING request_count INTO v_count;

  RETURN v_count <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_api_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_api_rate_limit(text, integer, integer) TO service_role;

CREATE TABLE IF NOT EXISTS public.generation_batches (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL,
  variation_slots integer[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, batch_id)
);
CREATE INDEX IF NOT EXISTS generation_batches_created_at_idx
  ON public.generation_batches (created_at);
CREATE INDEX IF NOT EXISTS generation_batches_user_created_at_idx
  ON public.generation_batches (user_id, created_at DESC);

ALTER TABLE public.generation_batches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.generation_batches FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.generation_batches TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_generation_batch(
  p_user_id uuid,
  p_batch_id uuid,
  p_variation_index integer
)
RETURNS TABLE (allowed boolean, reason text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan text;
  v_used integer;
  v_slots integer[];
BEGIN
  IF p_user_id IS NULL OR p_batch_id IS NULL OR p_variation_index NOT IN (1, 2) THEN
    RETURN QUERY SELECT false, 'invalid_request'::text;
    RETURN;
  END IF;

  -- Serialize reservations for one account before checking either the batch
  -- or the plan quota. This prevents parallel calls from racing any plan cap.
  DELETE FROM public.generation_batches
    WHERE user_id = p_user_id AND created_at < now() - interval '90 days';
  SELECT plan, COALESCE(generations_used, 0)
    INTO v_plan, v_used
    FROM public.profiles
    WHERE id = p_user_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'profile_not_found'::text;
    RETURN;
  END IF;

  IF v_plan = 'banned' THEN
    RETURN QUERY SELECT false, 'banned'::text;
    RETURN;
  END IF;

  SELECT variation_slots INTO v_slots
    FROM public.generation_batches
    WHERE user_id = p_user_id AND batch_id = p_batch_id
    FOR UPDATE;

  IF FOUND THEN
    IF p_variation_index = ANY(v_slots) OR cardinality(v_slots) >= 2 THEN
      RETURN QUERY SELECT false, 'variation_already_reserved'::text;
      RETURN;
    END IF;

    UPDATE public.generation_batches
      SET variation_slots = array_append(v_slots, p_variation_index)
      WHERE user_id = p_user_id AND batch_id = p_batch_id;

    RETURN QUERY SELECT true, 'variation_reserved'::text;
    RETURN;
  END IF;

  IF v_plan = 'pro' AND (
    SELECT count(*) FROM public.generation_batches
    WHERE user_id = p_user_id AND created_at >= now() - interval '24 hours'
  ) >= 30 THEN
    RETURN QUERY SELECT false, 'daily_limit'::text;
    RETURN;
  END IF;

  IF v_plan = 'agency' AND (
    SELECT count(*) FROM public.generation_batches
    WHERE user_id = p_user_id AND created_at >= now() - interval '24 hours'
  ) >= 60 THEN
    RETURN QUERY SELECT false, 'daily_limit'::text;
    RETURN;
  END IF;

  IF COALESCE(v_plan, 'free') = 'free' AND v_used >= 3 THEN
    RETURN QUERY SELECT false, 'limit_reached'::text;
    RETURN;
  END IF;

  UPDATE public.profiles
    SET generations_used = v_used + 1
    WHERE id = p_user_id;

  INSERT INTO public.generation_batches (user_id, batch_id, variation_slots)
    VALUES (p_user_id, p_batch_id, ARRAY[p_variation_index]);

  RETURN QUERY SELECT true, 'reserved'::text;
END;
$$;
REVOKE ALL ON FUNCTION public.reserve_generation_batch(uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_generation_batch(uuid, uuid, integer) TO service_role;

CREATE TABLE IF NOT EXISTS public.billing_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'paystack',
  email text NOT NULL,
  plan text NOT NULL CHECK (plan IN ('pro', 'agency')),
  reference text NOT NULL UNIQUE,
  plan_code text NOT NULL,
  authorization_url text,
  customer_code text,
  subscription_code text,
  email_token text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'non-renewing', 'attention', 'cancelled', 'failed')),
  next_payment_date timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS billing_subscriptions_user_created_idx
  ON public.billing_subscriptions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS billing_subscriptions_customer_idx
  ON public.billing_subscriptions (customer_code);
CREATE INDEX IF NOT EXISTS billing_subscriptions_code_idx
  ON public.billing_subscriptions (subscription_code);

ALTER TABLE public.billing_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.billing_subscriptions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.billing_subscriptions TO service_role;

CREATE TABLE IF NOT EXISTS public.billing_events (
  event_key text PRIMARY KEY,
  event_name text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  processed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.billing_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.billing_events TO service_role;

-- Existing preview routes already enforce this timestamp when it is present.
-- Existing rows remain unchanged; new saves set a seven-day expiry in the API.


-- Release only the failed variation. A successful sibling variation keeps
-- the shared brief reservation and its quota charge.
CREATE OR REPLACE FUNCTION public.release_generation_batch(
  p_user_id uuid,
  p_batch_id uuid,
  p_variation_index integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $
DECLARE
  v_slots integer[];
  v_remaining integer[];
BEGIN
  IF p_user_id IS NULL OR p_batch_id IS NULL OR p_variation_index NOT IN (1, 2) THEN
    RETURN false;
  END IF;

  PERFORM 1 FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  SELECT variation_slots INTO v_slots
    FROM public.generation_batches
    WHERE user_id = p_user_id AND batch_id = p_batch_id
    FOR UPDATE;
  IF NOT FOUND OR NOT (p_variation_index = ANY(v_slots)) THEN
    RETURN false;
  END IF;

  SELECT COALESCE(array_agg(slot), ARRAY[]::integer[])
    INTO v_remaining
    FROM unnest(v_slots) AS slots(slot)
    WHERE slot <> p_variation_index;

  IF cardinality(v_remaining) = 0 THEN
    DELETE FROM public.generation_batches
      WHERE user_id = p_user_id AND batch_id = p_batch_id;
    UPDATE public.profiles
      SET generations_used = GREATEST(COALESCE(generations_used, 0) - 1, 0)
      WHERE id = p_user_id;
  ELSE
    UPDATE public.generation_batches
      SET variation_slots = v_remaining
      WHERE user_id = p_user_id AND batch_id = p_batch_id;
  END IF;

  RETURN true;
END;
$;
REVOKE ALL ON FUNCTION public.release_generation_batch(uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_generation_batch(uuid, uuid, integer) TO service_role;

NOTIFY pgrst, 'reload schema';

ALTER TABLE public.billing_subscriptions
  ADD COLUMN IF NOT EXISTS amount bigint,
  ADD COLUMN IF NOT EXISTS currency text,
  ADD COLUMN IF NOT EXISTS authorization_url text;
