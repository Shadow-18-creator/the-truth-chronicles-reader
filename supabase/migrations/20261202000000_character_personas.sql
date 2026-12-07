-- ========================================================
-- Character Personas Table for Lovable Cloud Persistence
-- Stores compiled character system prompts and metadata
-- ========================================================

CREATE TABLE IF NOT EXISTS public.character_personas (
  character_id TEXT PRIMARY KEY,
  character_name TEXT NOT NULL,
  raw_personality TEXT NOT NULL,
  event_context TEXT NOT NULL,
  compiled_system_prompt TEXT NOT NULL,
  deployment_status TEXT NOT NULL DEFAULT 'deployed',
  voice_id TEXT NOT NULL DEFAULT 'onwK4e9ZLuTAKqWW03F9',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.character_personas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read compiled character personas" ON public.character_personas;
CREATE POLICY "Anyone can read compiled character personas"
  ON public.character_personas FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.character_personas TO anon, authenticated;
GRANT ALL ON public.character_personas TO service_role;
