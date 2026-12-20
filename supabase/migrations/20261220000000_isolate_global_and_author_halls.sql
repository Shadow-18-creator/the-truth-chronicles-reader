-- =============================================================================
-- Logical Isolation for Global Halls vs Per-Sanctuary Author Rooms
-- All rooms live on the Super Admin Supabase connection, strictly partitioned:
--   - Global Halls:   kind = 'global' AND sanctuary_id IS NULL
--   - Author Rooms:   kind = 'author' AND dedicated sanctuary_id (1 per sanctuary)
-- =============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'chat_rooms' AND column_name = 'sanctuary_id'
  ) THEN
    ALTER TABLE public.chat_rooms
      ADD COLUMN sanctuary_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Backfill sanctuary_id for existing author rooms matching slug = 'author-<roomSlug>'
UPDATE public.chat_rooms cr
SET sanctuary_id = r.id
FROM public.rooms r
WHERE cr.kind = 'author'
  AND cr.sanctuary_id IS NULL
  AND cr.slug = ('author-' || r.slug);

-- Ensure at most one Author Room per sanctuary
CREATE UNIQUE INDEX IF NOT EXISTS chat_rooms_one_author_hall_per_sanctuary_idx
  ON public.chat_rooms (sanctuary_id)
  WHERE sanctuary_id IS NOT NULL AND kind = 'author';

-- Fast room-partitioned message lookups
CREATE INDEX IF NOT EXISTS chat_messages_room_created_idx
  ON public.chat_messages (room_id, created_at DESC);
