-- TTL / retention cleanup policy for per-reader Keeper progress records.
-- Deletes stale, incomplete reading-progress rows older than p_retention_days (default 90 days)
-- while preserving completed chapter unlocks for spoiler-safe Keeper memory.

CREATE INDEX IF NOT EXISTS keeper_reader_progress_heartbeat_idx
  ON public.keeper_reader_progress (last_heartbeat_at)
  WHERE completed_at IS NULL;

CREATE OR REPLACE FUNCTION public.cleanup_stale_keeper_reader_progress(
  p_retention_days INT DEFAULT 90
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INT;
BEGIN
  IF p_retention_days < 1 THEN
    RAISE EXCEPTION 'p_retention_days must be at least 1';
  END IF;

  DELETE FROM public.keeper_reader_progress
  WHERE completed_at IS NULL
    AND last_heartbeat_at < now() - make_interval(days => p_retention_days);

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_stale_keeper_reader_progress(INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_stale_keeper_reader_progress(INT) TO service_role;
