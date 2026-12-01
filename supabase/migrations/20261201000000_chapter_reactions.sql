-- ========================================================
-- Chapter Inline Mood Reactions Migration
-- Supports Chilling, Heartbreaking, Plot Twist, and Fire taps
-- ========================================================

CREATE TABLE IF NOT EXISTS public.chapter_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL,
  reaction TEXT NOT NULL CHECK (reaction IN ('chilling', 'heartbreaking', 'plot_twist', 'fire')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (chapter_id, actor_id, reaction)
);

CREATE INDEX IF NOT EXISTS chapter_reactions_chapter_idx
  ON public.chapter_reactions(chapter_id);

ALTER TABLE public.chapter_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read chapter reactions" ON public.chapter_reactions;
CREATE POLICY "Anyone can read chapter reactions"
  ON public.chapter_reactions FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.chapter_reactions TO anon, authenticated;
GRANT ALL ON public.chapter_reactions TO service_role;
