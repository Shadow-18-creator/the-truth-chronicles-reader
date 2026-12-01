CREATE TABLE public.reader_progress (
  user_id uuid PRIMARY KEY,
  highest_unlocked_chapter integer NOT NULL DEFAULT 1 CHECK (highest_unlocked_chapter >= 1),
  last_read_chapter_id uuid REFERENCES public.chapters(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.reader_progress TO authenticated;
GRANT ALL ON public.reader_progress TO service_role;

ALTER TABLE public.reader_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY reader_progress_select_own
  ON public.reader_progress FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY reader_progress_insert_own
  ON public.reader_progress FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY reader_progress_update_own
  ON public.reader_progress FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);