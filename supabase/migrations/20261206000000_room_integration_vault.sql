CREATE TABLE IF NOT EXISTS public.room_integrations (
  room_id UUID PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  config_ciphertext TEXT NOT NULL,
  config_nonce TEXT NOT NULL,
  key_version SMALLINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.room_integrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.room_integrations FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.room_integrations TO service_role;

DROP POLICY IF EXISTS "Authors create draft rooms" ON public.rooms;
CREATE POLICY "Authors create draft rooms"
  ON public.rooms FOR INSERT
  TO authenticated
  WITH CHECK (author_id = auth.uid() AND status = 'draft' AND is_featured = false);

GRANT INSERT ON TABLE public.rooms TO authenticated;

CREATE OR REPLACE FUNCTION public.set_room_integration_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER room_integrations_updated_at
  BEFORE UPDATE ON public.room_integrations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_room_integration_updated_at();
