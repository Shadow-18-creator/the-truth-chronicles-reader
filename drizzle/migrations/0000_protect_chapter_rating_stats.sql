CREATE OR REPLACE FUNCTION public.get_chapter_rating_stats()
RETURNS TABLE(chapter_id uuid, avg_rating numeric, rating_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT r.chapter_id, AVG(r.rating)::numeric, COUNT(*)::bigint
  FROM public.chapter_ratings AS r
  JOIN public.chapters AS c ON c.id = r.chapter_id
  WHERE c.published_at IS NOT NULL
  GROUP BY r.chapter_id
$$;

CREATE OR REPLACE FUNCTION public.get_chapter_rating_stat(_chapter_id uuid)
RETURNS TABLE(avg_rating numeric, rating_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT AVG(r.rating)::numeric, COUNT(*)::bigint
  FROM public.chapter_ratings AS r
  JOIN public.chapters AS c ON c.id = r.chapter_id
  WHERE c.id = _chapter_id
    AND c.published_at IS NOT NULL
$$;

REVOKE ALL ON FUNCTION public.get_chapter_rating_stats() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_chapter_rating_stat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_chapter_rating_stats() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_chapter_rating_stat(uuid) TO authenticated, service_role;