DROP POLICY IF EXISTS "Admins read compiled character personas" ON public.character_personas;
CREATE POLICY "Admins read compiled character personas"
  ON public.character_personas FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));