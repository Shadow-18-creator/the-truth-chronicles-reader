UPDATE public.chapters
SET room_id = (
  SELECT id FROM public.rooms
  WHERE slug = 'the-boy-who-saw-the-truth'
)
WHERE room_id IS NULL
  AND EXISTS (
    SELECT 1 FROM public.rooms
    WHERE slug = 'the-boy-who-saw-the-truth'
  );

UPDATE public.watcher_config
SET room_id = (
  SELECT id FROM public.rooms
  WHERE slug = 'the-boy-who-saw-the-truth'
)
WHERE room_id IS NULL
  AND EXISTS (
    SELECT 1 FROM public.rooms
    WHERE slug = 'the-boy-who-saw-the-truth'
  );

UPDATE public.watcher_chunks
SET room_id = (
  SELECT id FROM public.rooms
  WHERE slug = 'the-boy-who-saw-the-truth'
)
WHERE room_id IS NULL
  AND EXISTS (
    SELECT 1 FROM public.rooms
    WHERE slug = 'the-boy-who-saw-the-truth'
  );

CREATE INDEX IF NOT EXISTS chapters_room_id_number_idx
  ON public.chapters (room_id, number);

CREATE INDEX IF NOT EXISTS watcher_chunks_room_id_idx
  ON public.watcher_chunks (room_id);
