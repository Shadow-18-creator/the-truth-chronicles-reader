-- =============================================================================
-- 1. Ensure profile pictures in `avatars` bucket are publicly viewable by URL
--    so other readers can see a person's profile picture on their avatar.
-- 2. Restrict `has_role` and `user_chapters_rated_count` so authenticated users
--    cannot probe other users' roles or reading activity.
-- =============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Restrict `has_role`: non-admins may only check their own user ID.
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    WHEN _user_id = auth.uid() THEN EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role = _role
    )
    WHEN EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'::public.app_role
    ) THEN EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role = _role
    )
    ELSE false
  END
$$;

REVOKE EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated, service_role;

-- Restrict `user_chapters_rated_count`: non-admins may only read their own rating count.
CREATE OR REPLACE FUNCTION public.user_chapters_rated_count(_user_id UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN 0
    WHEN _user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'::public.app_role
    ) THEN (
      SELECT COUNT(*)::INTEGER FROM public.chapter_ratings WHERE user_id = _user_id
    )
    ELSE 0
  END
$$;

REVOKE EXECUTE ON FUNCTION public.user_chapters_rated_count(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_chapters_rated_count(UUID) TO authenticated, service_role;
