CREATE OR REPLACE FUNCTION public.force_chat_message_created_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.created_at := statement_timestamp();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.force_chat_message_created_at() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS chat_messages_force_created_at ON public.chat_messages;
CREATE TRIGGER chat_messages_force_created_at
  BEFORE INSERT ON public.chat_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.force_chat_message_created_at();

DROP POLICY IF EXISTS "Signed-in readers can browse messages" ON public.chat_messages;
CREATE POLICY "Signed-in readers can browse active halls"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR EXISTS (
      SELECT 1
      FROM public.chat_rooms AS room
      WHERE room.id = chat_messages.room_id
        AND room.kind IN ('global'::public.room_kind, 'author'::public.room_kind)
    )
  );

DROP POLICY IF EXISTS "Signed-in readers can browse comments" ON public.comments;
CREATE POLICY "Readers can browse comments on published chapters"
  ON public.comments FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR EXISTS (
      SELECT 1
      FROM public.chapters AS chapter
      WHERE chapter.id = comments.chapter_id
        AND chapter.published_at IS NOT NULL
    )
  );

DROP POLICY IF EXISTS "Users edit own comments" ON public.comments;
CREATE POLICY "Unblocked users edit own comments"
  ON public.comments FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND NOT public.is_blocked(auth.uid()))
  WITH CHECK (auth.uid() = user_id AND NOT public.is_blocked(auth.uid()));

DROP POLICY IF EXISTS "Users like messages" ON public.message_likes;
CREATE POLICY "Users like messages they received"
  ON public.message_likes FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = liker_id
    AND liker_id <> recipient_id
    AND EXISTS (
      SELECT 1
      FROM public.chat_messages AS message
      WHERE message.id = message_likes.message_id
        AND message.user_id = message_likes.recipient_id
    )
  );

DROP POLICY IF EXISTS "Users insert own profile" ON public.profiles;
CREATE POLICY "Users insert own profile and portrait"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND (
      avatar_url IS NULL
      OR (
        avatar_url LIKE '%/storage/v1/object/public/avatars/%'
        AND split_part(avatar_url, '/', 3) = split_part(auth.jwt() ->> 'iss', '/', 3)
        AND split_part(
          regexp_replace(avatar_url, '^https?://[^/]+/storage/v1/object/public/avatars/', ''),
          '/',
          1
        ) = id::text
      )
    )
  );

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile and portrait"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND (
      avatar_url IS NULL
      OR (
        avatar_url LIKE '%/storage/v1/object/public/avatars/%'
        AND split_part(avatar_url, '/', 3) = split_part(auth.jwt() ->> 'iss', '/', 3)
        AND split_part(
          regexp_replace(avatar_url, '^https?://[^/]+/storage/v1/object/public/avatars/', ''),
          '/',
          1
        ) = id::text
      )
    )
  );