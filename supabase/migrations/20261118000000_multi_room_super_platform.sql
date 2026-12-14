-- ========================================================
-- Multi-Room Super Platform Migration
-- Enables multi-tenant author rooms & super admin governance
-- ========================================================

-- 1. Create rooms table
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
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Add room_id to chapters, watcher_config, watcher_chunks if not present
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'chapters' AND column_name = 'room_id'
  ) THEN
    ALTER TABLE public.chapters ADD COLUMN room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'watcher_config' AND column_name = 'room_id'
  ) THEN
    ALTER TABLE public.watcher_config ADD COLUMN room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'watcher_chunks' AND column_name = 'room_id'
  ) THEN
    ALTER TABLE public.watcher_chunks ADD COLUMN room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE;
  END IF;
END $$;

-- 3. Seed Default Primary Room (The Boy Who Saw The Truth) and a Cloned Room
INSERT INTO public.rooms (slug, title, author_name, description, genre, tags, is_featured, status)
VALUES 
  (
    'the-boy-who-saw-the-truth',
    'The Boy Who Saw The Truth',
    'The First Scribe',
    'A serial novel of veils and shadows. Journey with the seeker through mystical halls, hidden lore, and forgotten truths.',
    'Mystic Lore',
    ARRAY['Mystic', 'Dark Fantasy', 'Veils', 'Lore'],
    true,
    'published'
  ),
  (
    'chronicles-of-the-astral-veil',
    'Chronicles of the Astral Veil',
    'Elysia Shadow',
    'Echoes from the boundary between the living world and the star-woven sanctum. A separate author universe with its own lore.',
    'Astral Fantasy',
    ARRAY['Astral', 'Magic', 'Adventure'],
    false,
    'published'
  )
ON CONFLICT (slug) DO UPDATE 
SET title = EXCLUDED.title,
    description = EXCLUDED.description;

-- 4. Associate existing chapters and watcher config with the primary room
UPDATE public.chapters 
SET room_id = (SELECT id FROM public.rooms WHERE slug = 'the-boy-who-saw-the-truth' LIMIT 1)
WHERE room_id IS NULL;

UPDATE public.watcher_config 
SET room_id = (SELECT id FROM public.rooms WHERE slug = 'the-boy-who-saw-the-truth' LIMIT 1)
WHERE room_id IS NULL;

-- 5. Helper function to check super_admin
CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND (role = 'super_admin' OR role = 'admin')
  );
$$;

-- 6. Helper function to check room_admin
CREATE OR REPLACE FUNCTION public.has_room_role(_user_id UUID, _room_id UUID, _role TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND (
      role = 'super_admin' OR 
      role = 'admin' OR 
      (role = _role AND (room_id = _room_id OR room_id IS NULL))
    )
  );
$$;

-- 7. Row Level Security for Rooms
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view published rooms" ON public.rooms;
CREATE POLICY "Public can view published rooms"
  ON public.rooms FOR SELECT
  USING (status = 'published' OR is_super_admin(auth.uid()) OR author_id = auth.uid());

DROP POLICY IF EXISTS "Super admins can manage all rooms" ON public.rooms;
CREATE POLICY "Super admins can manage all rooms"
  ON public.rooms FOR ALL
  TO authenticated
  USING (is_super_admin(auth.uid()))
  WITH CHECK (is_super_admin(auth.uid()));

DROP POLICY IF EXISTS "Authors can update own rooms" ON public.rooms;
CREATE POLICY "Authors can update own rooms"
  ON public.rooms FOR UPDATE
  TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());

GRANT SELECT ON public.rooms TO anon, authenticated;
GRANT ALL ON public.rooms TO service_role;
