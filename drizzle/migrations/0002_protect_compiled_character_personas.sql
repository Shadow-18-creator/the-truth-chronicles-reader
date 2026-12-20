CREATE TABLE IF NOT EXISTS public.character_personas (
  character_id text PRIMARY KEY,
  character_name text NOT NULL,
  raw_personality text NOT NULL,
  event_context text NOT NULL,
  compiled_system_prompt text NOT NULL,
  deployment_status text NOT NULL DEFAULT 'deployed',
  room_id uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.character_personas
  ADD COLUMN IF NOT EXISTS room_id uuid;

ALTER TABLE public.character_personas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read compiled character personas" ON public.character_personas;
DROP POLICY IF EXISTS "Admins read compiled character personas" ON public.character_personas;
REVOKE ALL ON TABLE public.character_personas FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.character_personas TO authenticated;
GRANT ALL ON TABLE public.character_personas TO service_role;
CREATE POLICY "Admins read compiled character personas"
  ON public.character_personas FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));