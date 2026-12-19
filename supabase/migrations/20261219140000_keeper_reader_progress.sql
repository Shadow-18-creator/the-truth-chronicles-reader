-- Per-reader chapter completion tracking for The Keeper's spoiler-safe memory.
CREATE TABLE IF NOT EXISTS public.keeper_reader_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reader_key TEXT NOT NULL,
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  chapter_id UUID NOT NULL,
  chapter_number INT NOT NULL,
  elapsed_seconds INT NOT NULL DEFAULT 0,
  scroll_intervals INT NOT NULL DEFAULT 0,
  max_scroll_percent INT NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (reader_key, room_id, chapter_id)
);

CREATE INDEX IF NOT EXISTS keeper_reader_progress_lookup_idx
  ON public.keeper_reader_progress (reader_key, room_id, completed_at);

ALTER TABLE public.keeper_reader_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated readers can view their own Keeper progress" ON public.keeper_reader_progress;
CREATE POLICY "Authenticated readers can view their own Keeper progress"
  ON public.keeper_reader_progress FOR SELECT
  TO authenticated
  USING (reader_key = ('user:' || auth.uid()::text));

GRANT SELECT ON public.keeper_reader_progress TO authenticated;
GRANT ALL ON public.keeper_reader_progress TO service_role;
