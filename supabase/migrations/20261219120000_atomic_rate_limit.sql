-- Atomic rate-limit counter increment to eliminate read-then-write race conditions
CREATE OR REPLACE FUNCTION public.increment_rate_limit(
  p_key TEXT,
  p_action TEXT,
  p_bucket TIMESTAMPTZ,
  p_limit INTEGER
)
RETURNS TABLE(allowed BOOLEAN, current_count INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  INSERT INTO public.rate_limits (key, action, bucket, count, updated_at)
  VALUES (p_key, p_action, p_bucket, 1, now())
  ON CONFLICT (key, action, bucket)
  DO UPDATE SET
    count = public.rate_limits.count + 1,
    updated_at = now()
  RETURNING public.rate_limits.count INTO v_count;

  RETURN QUERY SELECT (v_count <= p_limit), v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_rate_limit(TEXT, TEXT, TIMESTAMPTZ, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_rate_limit(TEXT, TEXT, TIMESTAMPTZ, INTEGER) TO service_role;
