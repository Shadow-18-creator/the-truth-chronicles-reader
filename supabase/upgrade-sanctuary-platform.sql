-- =============================================================================
-- Truth Chronicles — Full Multi-Sanctuary Platform Schema Upgrade
-- 100% additive & idempotent (zero DROP / DELETE / TRUNCATE statements).
-- Brings the original database schema up to date with the upgraded platform.
-- =============================================================================

-- 1. Super Admin helper (compatible with existing public.app_role enum)
CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role::text IN ('admin', 'super_admin')
  );
$$;

-- 2. Sanctuary Theme Templates Catalog (10 Swift-Mode UI Palettes)
CREATE TABLE IF NOT EXISTS public.sanctuary_themes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  vibe TEXT NOT NULL,
  tone TEXT NOT NULL CHECK (tone IN ('dark', 'light')),
  description TEXT NOT NULL,
  swatch JSONB NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.sanctuary_themes (id, name, vibe, tone, description, swatch, sort_order)
VALUES
  ('obsidian-gold', 'Obsidian & Gold', 'Dark Mystic', 'dark', 'Deep void navy with arcane gold — the signature Truth Chronicles look.', '{"bg":"#0d1224","card":"#151c33","primary":"#d9b05c","accent":"#5b6ee1","text":"#f2eee5"}'::jsonb, 1),
  ('crimson-citadel', 'Crimson Citadel', 'Dark Fantasy', 'dark', 'Charcoal-plum fortress halls lit by aged ruby and forged brass.', '{"bg":"#170e14","card":"#241620","primary":"#d45c6a","accent":"#9e3a4b","text":"#f3e8e6"}'::jsonb, 2),
  ('emerald-wilds', 'Emerald Wilds', 'Natural', 'dark', 'Ancient moss and deep pine canopy threaded with pale woodland gold.', '{"bg":"#0c1814","card":"#13261f","primary":"#6bbf8e","accent":"#c9a85c","text":"#eaf2ec"}'::jsonb, 3),
  ('sunlit-parchment', 'Sunlit Parchment', 'Light Classic', 'light', 'Warm cream linen pages with espresso ink and burnished bronze accents.', '{"bg":"#f6efe2","card":"#fffaf0","primary":"#9c6b2f","accent":"#5c4a38","text":"#261c14"}'::jsonb, 4),
  ('ivory-archive', 'Ivory Archive', 'Light Editorial', 'light', 'Crisp alabaster gallery paper paired with slate ink and royal sapphire.', '{"bg":"#f4f6fa","card":"#ffffff","primary":"#2f5bb7","accent":"#6d7f9e","text":"#182236"}'::jsonb, 5),
  ('lunar-dreamscape', 'Lunar Dreamscape', 'Dreamy', 'dark', 'Soft indigo twilight veiled with pearl-silver and gentle lavender mist.', '{"bg":"#161529","card":"#211f3b","primary":"#c4b5fd","accent":"#93a5cf","text":"#f1eefc"}'::jsonb, 6),
  ('ethereal-mist', 'Ethereal Mist', 'Natural Ethereal', 'light', 'Airy dawn seafoam-pearl with soft teal-slate ink and champagne gold.', '{"bg":"#edf5f3","card":"#f7fbfa","primary":"#2d7d76","accent":"#b8954c","text":"#18302e"}'::jsonb, 7),
  ('amber-scriptorium', 'Amber Scriptorium', 'Cozy Library', 'dark', 'Candlelit walnut shelves bathed in warm honey-amber and soft parchment.', '{"bg":"#17110c","card":"#241b13","primary":"#e09f4e","accent":"#a66c38","text":"#f5ece0"}'::jsonb, 8),
  ('astral-glacier', 'Astral Glacier', 'Mythic Frost', 'dark', 'Arctic midnight blue sharpened with glacial cyan and crisp starlight.', '{"bg":"#0a1520","card":"#122334","primary":"#67c8e8","accent":"#88a6d6","text":"#eaf4fb"}'::jsonb, 9),
  ('dusk-blossom', 'Dusk Blossom', 'Dreamy Dusk', 'dark', 'Velvet plum-mauve evening skies warmed with dusty rose-gold highlights.', '{"bg":"#1c121e","card":"#2a1b2d","primary":"#e39eb1","accent":"#c79a6b","text":"#f7eef2"}'::jsonb, 10)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  vibe = EXCLUDED.vibe,
  tone = EXCLUDED.tone,
  description = EXCLUDED.description,
  swatch = EXCLUDED.swatch,
  sort_order = EXCLUDED.sort_order;

ALTER TABLE public.sanctuary_themes ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.sanctuary_themes TO anon, authenticated;
GRANT ALL ON public.sanctuary_themes TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sanctuary_themes' AND policyname = 'Themes readable by everyone') THEN
    CREATE POLICY "Themes readable by everyone" ON public.sanctuary_themes FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sanctuary_themes' AND policyname = 'Super admins manage themes') THEN
    CREATE POLICY "Super admins manage themes"
      ON public.sanctuary_themes FOR ALL TO authenticated
      USING (public.is_super_admin((select auth.uid())))
      WITH CHECK (public.is_super_admin((select auth.uid())));
  END IF;
END $$;

-- 3. Sanctuaries / Rooms Table (core multi-sanctuary registry)
CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  description TEXT,
  genre TEXT DEFAULT 'Mystic Fantasy',
  tags TEXT[] DEFAULT ARRAY['Mystic', 'Serial Novel', 'Veils']::TEXT[],
  cover_url TEXT,
  banner_url TEXT,
  is_featured BOOLEAN DEFAULT false,
  status TEXT DEFAULT 'published' CHECK (status IN ('published', 'draft', 'archived')),
  theme_id TEXT NOT NULL DEFAULT 'obsidian-gold',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS theme_id TEXT NOT NULL DEFAULT 'obsidian-gold';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rooms_theme_id_check') THEN
    ALTER TABLE public.rooms
      ADD CONSTRAINT rooms_theme_id_check CHECK (
        theme_id IN (
          'obsidian-gold','crimson-citadel','emerald-wilds','sunlit-parchment',
          'ivory-archive','lunar-dreamscape','ethereal-mist','amber-scriptorium',
          'astral-glacier','dusk-blossom'
        )
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rooms_theme_id_fkey') THEN
    ALTER TABLE public.rooms
      ADD CONSTRAINT rooms_theme_id_fkey
      FOREIGN KEY (theme_id) REFERENCES public.sanctuary_themes(id)
      ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
END $$;

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.rooms TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.rooms TO authenticated;
GRANT ALL ON public.rooms TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rooms' AND policyname = 'Public can view published rooms') THEN
    CREATE POLICY "Public can view published rooms"
      ON public.rooms FOR SELECT
      USING (status = 'published' OR public.is_super_admin((select auth.uid())) OR author_id = (select auth.uid()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rooms' AND policyname = 'Super admins can manage all rooms') THEN
    CREATE POLICY "Super admins can manage all rooms"
      ON public.rooms FOR ALL TO authenticated
      USING (public.is_super_admin((select auth.uid())))
      WITH CHECK (public.is_super_admin((select auth.uid())));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rooms' AND policyname = 'Authors can update own rooms') THEN
    CREATE POLICY "Authors can update own rooms"
      ON public.rooms FOR UPDATE TO authenticated
      USING (author_id = (select auth.uid()))
      WITH CHECK (author_id = (select auth.uid()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rooms' AND policyname = 'Authors create draft rooms') THEN
    CREATE POLICY "Authors create draft rooms"
      ON public.rooms FOR INSERT TO authenticated
      WITH CHECK (author_id = (select auth.uid()) AND status = 'draft' AND is_featured = false);
  END IF;
END $$;

-- 4. Seed Default Sanctuaries & Assign Primary to Super Admin
INSERT INTO public.rooms (slug, title, author_name, description, genre, tags, is_featured, status, theme_id)
VALUES
  (
    'the-boy-who-saw-the-truth',
    'The Boy Who Saw The Truth',
    'Super Admin',
    'A serial novel of veils and shadows. Journey with the seeker through mystical halls, hidden lore, and forgotten truths.',
    'Dark Fantasy',
    ARRAY['chronicle', 'mystery', 'magic', 'prophecy'],
    true,
    'published',
    'obsidian-gold'
  ),
  (
    'chronicles-of-the-astral-veil',
    'Chronicles of the Astral Veil',
    'Elysia Shadow',
    'Echoes from the boundary between the living world and the star-woven sanctum. A separate author universe with its own lore.',
    'Astral Fantasy',
    ARRAY['Astral', 'Magic', 'Adventure'],
    false,
    'published',
    'obsidian-gold'
  )
ON CONFLICT (slug) DO NOTHING;

UPDATE public.rooms AS r
SET
  author_id = admin_role.user_id,
  author_name = COALESCE(NULLIF(TRIM(p.display_name), ''), NULLIF(TRIM(p.username), ''), 'Super Admin'),
  updated_at = now()
FROM (
  SELECT user_id FROM public.user_roles
  WHERE role::text IN ('super_admin', 'admin')
  ORDER BY created_at ASC LIMIT 1
) AS admin_role
LEFT JOIN public.profiles AS p ON p.id = admin_role.user_id
WHERE r.slug = 'the-boy-who-saw-the-truth' AND r.author_id IS NULL;

-- 5. Link Existing Tables to Sanctuaries (additive room_id / sanctuary_id columns & indexes)
DO $$
BEGIN
  IF to_regclass('public.chapters') IS NOT NULL THEN
    ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
    ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS source_chapter_id UUID;
    UPDATE public.chapters SET room_id = (SELECT id FROM public.rooms WHERE slug = 'the-boy-who-saw-the-truth' LIMIT 1) WHERE room_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS chapters_room_source_idx
      ON public.chapters (room_id, source_chapter_id)
      WHERE source_chapter_id IS NOT NULL;
  END IF;
  IF to_regclass('public.watcher_config') IS NOT NULL THEN
    ALTER TABLE public.watcher_config ADD COLUMN IF NOT EXISTS room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
    UPDATE public.watcher_config SET room_id = (SELECT id FROM public.rooms WHERE slug = 'the-boy-who-saw-the-truth' LIMIT 1) WHERE room_id IS NULL;
  END IF;
  IF to_regclass('public.watcher_chunks') IS NOT NULL THEN
    ALTER TABLE public.watcher_chunks ADD COLUMN IF NOT EXISTS room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
  END IF;
  IF to_regclass('public.character_personas') IS NOT NULL THEN
    ALTER TABLE public.character_personas ADD COLUMN IF NOT EXISTS room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
  END IF;
  IF to_regclass('public.chat_rooms') IS NOT NULL THEN
    ALTER TABLE public.chat_rooms ADD COLUMN IF NOT EXISTS sanctuary_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
    CREATE UNIQUE INDEX IF NOT EXISTS chat_rooms_one_author_hall_per_sanctuary_idx
      ON public.chat_rooms (sanctuary_id)
      WHERE sanctuary_id IS NOT NULL AND kind = 'author';
  END IF;
  IF to_regclass('public.chat_messages') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS chat_messages_room_created_idx
      ON public.chat_messages (room_id, created_at DESC);
  END IF;
END $$;

-- 6. Encrypted Per-Sanctuary Integration Vault (Host Keys)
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

CREATE OR REPLACE FUNCTION public.set_room_integration_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'room_integrations_updated_at') THEN
    CREATE TRIGGER room_integrations_updated_at
      BEFORE UPDATE ON public.room_integrations
      FOR EACH ROW EXECUTE FUNCTION public.set_room_integration_updated_at();
  END IF;
END $$;

-- 7. Provisioning & Sync Audit Log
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
GRANT SELECT ON public.sanctuary_provisioning_runs TO authenticated;
GRANT ALL ON public.sanctuary_provisioning_runs TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sanctuary_provisioning_runs' AND policyname = 'Room owners and super admins can view provisioning runs') THEN
    CREATE POLICY "Room owners and super admins can view provisioning runs"
      ON public.sanctuary_provisioning_runs FOR SELECT TO authenticated
      USING (
        public.is_super_admin((select auth.uid()))
        OR EXISTS (
          SELECT 1 FROM public.rooms r
          WHERE r.id = sanctuary_provisioning_runs.room_id AND r.author_id = (select auth.uid())
        )
      );
  END IF;
END $$;

-- 8. Per-Sanctuary Keeper Spoiler-Safe Reading Progress
CREATE TABLE IF NOT EXISTS public.keeper_reader_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reader_key TEXT NOT NULL,
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  chapter_id UUID NOT NULL,
  chapter_number INT NOT NULL,
  elapsed_seconds INT NOT NULL DEFAULT 0,
  scroll_intervals INT NOT NULL DEFAULT 0,
  max_scroll_percent INT NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (reader_key, room_id, chapter_id)
);

CREATE INDEX IF NOT EXISTS keeper_reader_progress_lookup_idx
  ON public.keeper_reader_progress (reader_key, room_id, completed_at);

ALTER TABLE public.keeper_reader_progress ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.keeper_reader_progress TO authenticated;
GRANT ALL ON public.keeper_reader_progress TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'keeper_reader_progress' AND policyname = 'Authenticated readers can view their own Keeper progress') THEN
    CREATE POLICY "Authenticated readers can view their own Keeper progress"
      ON public.keeper_reader_progress FOR SELECT TO authenticated
      USING (reader_key = ('user:' || (select auth.uid())::text));
  END IF;
END $$;

-- 9. Atomic rate-limit RPC (fixes false "too many requests" when missing)
DO $$
BEGIN
  IF to_regclass('public.rate_limits') IS NOT NULL THEN
    CREATE OR REPLACE FUNCTION public.increment_rate_limit(
      p_key TEXT,
      p_action TEXT,
      p_bucket TIMESTAMPTZ,
      p_limit INTEGER
    )
    RETURNS TABLE(allowed BOOLEAN, current_count INTEGER)
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public
    AS $fn$
    DECLARE
      v_count INTEGER;
    BEGIN
      INSERT INTO public.rate_limits (key, action, bucket, count, updated_at)
      VALUES (p_key, p_action, p_bucket, 1, now())
      ON CONFLICT (key, action, bucket)
      DO UPDATE SET
        count = public.rate_limits.count + 1,
        updated_at = now()
      RETURNING public.rate_limits.count INTO v_count;

      RETURN QUERY SELECT (v_count <= p_limit), v_count;
    END;
    $fn$;

    REVOKE ALL ON FUNCTION public.increment_rate_limit(TEXT, TEXT, TIMESTAMPTZ, INTEGER) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.increment_rate_limit(TEXT, TEXT, TIMESTAMPTZ, INTEGER) TO service_role;
  END IF;
END $$;

-- 10. Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
