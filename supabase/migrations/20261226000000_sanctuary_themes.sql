-- =============================================================================
-- Per-Sanctuary Uniform Swift-Mode UI Themes (10 Curated Palettes)
-- =============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'rooms' AND column_name = 'theme_id'
  ) THEN
    ALTER TABLE public.rooms
      ADD COLUMN theme_id TEXT NOT NULL DEFAULT 'obsidian-gold';
  END IF;
END $$;

ALTER TABLE public.rooms
  DROP CONSTRAINT IF EXISTS rooms_theme_id_check;

ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_theme_id_check CHECK (
    theme_id IN (
      'obsidian-gold',
      'crimson-citadel',
      'emerald-wilds',
      'sunlit-parchment',
      'ivory-archive',
      'lunar-dreamscape',
      'ethereal-mist',
      'amber-scriptorium',
      'astral-glacier',
      'dusk-blossom'
    )
  );
