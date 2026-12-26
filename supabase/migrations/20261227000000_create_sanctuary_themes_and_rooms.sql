-- =============================================================================
-- Truth Chronicles — Non-Destructive Setup for Sanctuaries & 10 UI Themes
-- Additive only (no existing tables, rows, or policies are removed). Safe to run on both
-- an existing project (ucqlyleprcdctnlggihc) and a fresh project (spkcqhmnaiylzcarffms).
-- =============================================================================

-- 1. Core Auth Support (only created if missing)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type
    WHERE typname = 'app_role' AND typnamespace = 'public'::regnamespace
  ) THEN
    CREATE TYPE public.app_role AS ENUM ('admin', 'user');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  bio TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.profiles TO anon, authenticated;
GRANT INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Profiles readable by everyone'
  ) THEN
    CREATE POLICY "Profiles readable by everyone"
      ON public.profiles FOR SELECT USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Users insert own profile'
  ) THEN
    CREATE POLICY "Users insert own profile"
      ON public.profiles FOR INSERT TO authenticated
      WITH CHECK ((select auth.uid()) = id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Users update own profile'
  ) THEN
    CREATE POLICY "Users update own profile"
      ON public.profiles FOR UPDATE TO authenticated
      USING ((select auth.uid()) = id)
      WITH CHECK ((select auth.uid()) = id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_roles' AND policyname = 'Users see own roles'
  ) THEN
    CREATE POLICY "Users see own roles"
      ON public.user_roles FOR SELECT TO authenticated
      USING ((select auth.uid()) = user_id);
  END IF;
END $$;

-- 2. Super Admin helper (compatible with existing app_role enum)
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

-- 3. Sanctuary UI Theme Templates Catalog (10 Curated Swift-Mode Palettes)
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
  (
    'obsidian-gold',
    'Obsidian & Gold',
    'Dark Mystic',
    'dark',
    'Deep void navy with arcane gold — the signature Truth Chronicles look.',
    '{"bg":"#0d1224","card":"#151c33","primary":"#d9b05c","accent":"#5b6ee1","text":"#f2eee5"}'::jsonb,
    1
  ),
  (
    'crimson-citadel',
    'Crimson Citadel',
    'Dark Fantasy',
    'dark',
    'Charcoal-plum fortress halls lit by aged ruby and forged brass.',
    '{"bg":"#170e14","card":"#241620","primary":"#d45c6a","accent":"#9e3a4b","text":"#f3e8e6"}'::jsonb,
    2
  ),
  (
    'emerald-wilds',
    'Emerald Wilds',
    'Natural',
    'dark',
    'Ancient moss and deep pine canopy threaded with pale woodland gold.',
    '{"bg":"#0c1814","card":"#13261f","primary":"#6bbf8e","accent":"#c9a85c","text":"#eaf2ec"}'::jsonb,
    3
  ),
  (
    'sunlit-parchment',
    'Sunlit Parchment',
    'Light Classic',
    'light',
    'Warm cream linen pages with espresso ink and burnished bronze accents.',
    '{"bg":"#f6efe2","card":"#fffaf0","primary":"#9c6b2f","accent":"#5c4a38","text":"#261c14"}'::jsonb,
    4
  ),
  (
    'ivory-archive',
    'Ivory Archive',
    'Light Editorial',
    'light',
    'Crisp alabaster gallery paper paired with slate ink and royal sapphire.',
    '{"bg":"#f4f6fa","card":"#ffffff","primary":"#2f5bb7","accent":"#6d7f9e","text":"#182236"}'::jsonb,
    5
  ),
  (
    'lunar-dreamscape',
    'Lunar Dreamscape',
    'Dreamy',
    'dark',
    'Soft indigo twilight veiled with pearl-silver and gentle lavender mist.',
    '{"bg":"#161529","card":"#211f3b","primary":"#c4b5fd","accent":"#93a5cf","text":"#f1eefc"}'::jsonb,
    6
  ),
  (
    'ethereal-mist',
    'Ethereal Mist',
    'Natural Ethereal',
    'light',
    'Airy dawn seafoam-pearl with soft teal-slate ink and champagne gold.',
    '{"bg":"#edf5f3","card":"#f7fbfa","primary":"#2d7d76","accent":"#b8954c","text":"#18302e"}'::jsonb,
    7
  ),
  (
    'amber-scriptorium',
    'Amber Scriptorium',
    'Cozy Library',
    'dark',
    'Candlelit walnut shelves bathed in warm honey-amber and soft parchment.',
    '{"bg":"#17110c","card":"#241b13","primary":"#e09f4e","accent":"#a66c38","text":"#f5ece0"}'::jsonb,
    8
  ),
  (
    'astral-glacier',
    'Astral Glacier',
    'Mythic Frost',
    'dark',
    'Arctic midnight blue sharpened with glacial cyan and crisp starlight.',
    '{"bg":"#0a1520","card":"#122334","primary":"#67c8e8","accent":"#88a6d6","text":"#eaf4fb"}'::jsonb,
    9
  ),
  (
    'dusk-blossom',
    'Dusk Blossom',
    'Dreamy Dusk',
    'dark',
    'Velvet plum-mauve evening skies warmed with dusty rose-gold highlights.',
    '{"bg":"#1c121e","card":"#2a1b2d","primary":"#e39eb1","accent":"#c79a6b","text":"#f7eef2"}'::jsonb,
    10
  )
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
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sanctuary_themes' AND policyname = 'Themes readable by everyone'
  ) THEN
    CREATE POLICY "Themes readable by everyone"
      ON public.sanctuary_themes FOR SELECT USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sanctuary_themes' AND policyname = 'Super admins manage themes'
  ) THEN
    CREATE POLICY "Super admins manage themes"
      ON public.sanctuary_themes FOR ALL TO authenticated
      USING (public.is_super_admin((select auth.uid())))
      WITH CHECK (public.is_super_admin((select auth.uid())));
  END IF;
END $$;

-- 4. Sanctuaries / Rooms Table (stores selected theme_id per sanctuary)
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
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'rooms_theme_id_check'
  ) THEN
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
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'rooms_theme_id_fkey'
  ) THEN
    ALTER TABLE public.rooms
      ADD CONSTRAINT rooms_theme_id_fkey
      FOREIGN KEY (theme_id) REFERENCES public.sanctuary_themes(id)
      ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
END $$;

-- 5. Link existing content tables to rooms if present (additive only)
DO $$
BEGIN
  IF to_regclass('public.chapters') IS NOT NULL THEN
    ALTER TABLE public.chapters
      ADD COLUMN IF NOT EXISTS room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
  END IF;
  IF to_regclass('public.watcher_config') IS NOT NULL THEN
    ALTER TABLE public.watcher_config
      ADD COLUMN IF NOT EXISTS room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
  END IF;
  IF to_regclass('public.watcher_chunks') IS NOT NULL THEN
    ALTER TABLE public.watcher_chunks
      ADD COLUMN IF NOT EXISTS room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
  END IF;
  IF to_regclass('public.character_personas') IS NOT NULL THEN
    ALTER TABLE public.character_personas
      ADD COLUMN IF NOT EXISTS room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
  END IF;
END $$;

-- 6. Seed Default Sanctuaries (only inserts if slug does not exist)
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

-- 7. Grant Super Admin role to your account if it already exists in auth.users
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::public.app_role
FROM auth.users
WHERE email = 'sharmadevansh0606@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;

-- Assign primary sanctuary to the Super Admin account if one exists
UPDATE public.rooms AS r
SET
  author_id = admin_role.user_id,
  author_name = COALESCE(
    NULLIF(TRIM(p.display_name), ''),
    NULLIF(TRIM(p.username), ''),
    'Super Admin'
  ),
  updated_at = now()
FROM (
  SELECT user_id
  FROM public.user_roles
  WHERE role::text IN ('super_admin', 'admin')
  ORDER BY created_at ASC
  LIMIT 1
) AS admin_role
LEFT JOIN public.profiles AS p ON p.id = admin_role.user_id
WHERE r.slug = 'the-boy-who-saw-the-truth'
  AND r.author_id IS NULL;

-- Backfill room_id on existing chapters if present (only where NULL)
DO $$
BEGIN
  IF to_regclass('public.chapters') IS NOT NULL THEN
    UPDATE public.chapters
    SET room_id = (SELECT id FROM public.rooms WHERE slug = 'the-boy-who-saw-the-truth' LIMIT 1)
    WHERE room_id IS NULL;
  END IF;
END $$;

-- 8. Row Level Security for public.rooms (both Super Admin & Sanctuary Owner can update)
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'rooms' AND policyname = 'Public can view published rooms'
  ) THEN
    CREATE POLICY "Public can view published rooms"
      ON public.rooms FOR SELECT
      USING (
        status = 'published'
        OR public.is_super_admin((select auth.uid()))
        OR author_id = (select auth.uid())
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'rooms' AND policyname = 'Super admins can manage all rooms'
  ) THEN
    CREATE POLICY "Super admins can manage all rooms"
      ON public.rooms FOR ALL TO authenticated
      USING (public.is_super_admin((select auth.uid())))
      WITH CHECK (public.is_super_admin((select auth.uid())));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'rooms' AND policyname = 'Authors can update own rooms'
  ) THEN
    CREATE POLICY "Authors can update own rooms"
      ON public.rooms FOR UPDATE TO authenticated
      USING (author_id = (select auth.uid()))
      WITH CHECK (author_id = (select auth.uid()));
  END IF;
END $$;

GRANT SELECT ON public.rooms TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.rooms TO authenticated;
GRANT ALL ON public.rooms TO service_role;

NOTIFY pgrst, 'reload schema';
