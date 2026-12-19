-- =============================================================================
-- Vault Provisioning Audit Log & Author -> Platform Sync Columns
-- =============================================================================

-- 1. Track source_chapter_id on chapters for idempotent Author DB -> Main DB sync
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'chapters' AND column_name = 'source_chapter_id'
  ) THEN
    ALTER TABLE public.chapters ADD COLUMN source_chapter_id UUID;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS chapters_room_source_idx
  ON public.chapters (room_id, source_chapter_id)
  WHERE source_chapter_id IS NOT NULL;

-- 2. Scope synced character_personas per sanctuary when present
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'character_personas'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'character_personas' AND column_name = 'room_id'
  ) THEN
    ALTER TABLE public.character_personas ADD COLUMN room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
  END IF;
END $$;

-- 3. Provisioning & sync audit log (no plaintext secrets)
CREATE TABLE IF NOT EXISTS public.sanctuary_provisioning_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  triggered_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
  steps_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  synced_chapters INT NOT NULL DEFAULT 0,
  synced_personas INT NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.sanctuary_provisioning_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Room owners and super admins can view provisioning runs" ON public.sanctuary_provisioning_runs;
CREATE POLICY "Room owners and super admins can view provisioning runs"
  ON public.sanctuary_provisioning_runs FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.rooms r
      WHERE r.id = sanctuary_provisioning_runs.room_id AND r.author_id = auth.uid()
    )
  );

GRANT SELECT ON public.sanctuary_provisioning_runs TO authenticated;
GRANT ALL ON public.sanctuary_provisioning_runs TO service_role;
