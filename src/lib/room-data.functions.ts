import { createServerFn } from "@tanstack/react-start";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { canManageSanctuary } from "@/lib/room-access.server";
import { asRoomPlatformClient } from "@/lib/room-database.types";
import { getRoomDatabase, PRIMARY_ROOM_SLUG } from "@/lib/room-integrations.server";

const roomSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

function getPublicFallbackClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function getPublishedRoom(slug: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: room, error } = await asRoomPlatformClient(supabaseAdmin)
    .from("rooms")
    .select("id, slug, title, author_name")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (error) throw new Error(`Could not resolve sanctuary: ${error.message}`);
  if (!room) throw new Error("This sanctuary is not published.");
  return room;
}

async function assertRoomManager(
  supabase: SupabaseClient<Database>,
  slug: string,
  userId: string,
  forbiddenMessage: string,
) {
  const { data: room, error } = await asRoomPlatformClient(supabase)
    .from("rooms")
    .select("id, slug, author_id")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!room || !(await canManageSanctuary(supabase, room, userId))) {
    throw new Error(forbiddenMessage);
  }
  return room;
}

/** Lists published chapters for a sanctuary, falling back to public chapters for the primary sanctuary. */
export const getRoomChapters = createServerFn({ method: "GET" })
  .inputValidator((input: { roomSlug: string }) => ({
    roomSlug: roomSlugSchema.parse(input.roomSlug),
  }))
  .handler(async ({ data }) => {
    try {
      const room = await getPublishedRoom(data.roomSlug);
      const publicClient = getPublicFallbackClient();
      if (publicClient) {
        const { data: synced, error: syncErr } = await asRoomPlatformClient(publicClient)
          .from("chapters")
          .select("id, number, slug, title, summary, published_at")
          .eq("room_id", room.id)
          .not("published_at", "is", null)
          .order("number", { ascending: true });
        if (!syncErr && synced && synced.length > 0) {
          return synced.map((ch) => ({
            ...ch,
            room_slug: room.slug,
            summary: ch.summary ?? "",
            content: "",
            published_at: ch.published_at ?? "",
          }));
        }
      }

      const { client, usesPlatformDatabase } = await getRoomDatabase(room.id, room.slug);
      const query = client
        .from("chapters")
        .select("id, number, slug, title, summary, published_at")
        .not("published_at", "is", null);
      const { data: chapters, error } = usesPlatformDatabase
        ? await query.eq("room_id", room.id).order("number", { ascending: true })
        : await query.order("number", { ascending: true });
      if (error) throw new Error(`Could not load sanctuary chapters: ${error.message}`);
      return (chapters ?? []).map((ch) => ({
        ...ch,
        room_slug: room.slug,
        summary: ch.summary ?? "",
        content: "",
        published_at: ch.published_at ?? "",
      }));
    } catch (err) {
      if (data.roomSlug === PRIMARY_ROOM_SLUG) {
        const publicClient = getPublicFallbackClient();
        if (publicClient) {
          const { data: chapters, error } = await publicClient
            .from("chapters")
            .select("id, number, slug, title, summary, published_at")
            .not("published_at", "is", null)
            .order("number", { ascending: true });
          if (!error && chapters) {
            return chapters.map((ch) => ({
              ...ch,
              room_slug: PRIMARY_ROOM_SLUG,
              summary: ch.summary ?? "",
              content: "",
              published_at: ch.published_at ?? "",
            }));
          }
        }
      }
      throw err;
    }
  });

/** Loads a single published chapter by slug for a sanctuary. */
export const getRoomChapter = createServerFn({ method: "GET" })
  .inputValidator((input: { roomSlug: string; chapterSlug: string }) => ({
    roomSlug: roomSlugSchema.parse(input.roomSlug),
    chapterSlug: z.string().trim().min(1).max(150).parse(input.chapterSlug),
  }))
  .handler(async ({ data }) => {
    try {
      const room = await getPublishedRoom(data.roomSlug);
      const publicClient = getPublicFallbackClient();
      if (publicClient) {
        const { data: synced, error: syncErr } = await asRoomPlatformClient(publicClient)
          .from("chapters")
          .select("id, number, slug, title, summary, content, published_at")
          .eq("room_id", room.id)
          .eq("slug", data.chapterSlug)
          .not("published_at", "is", null)
          .maybeSingle();
        if (!syncErr && synced) {
          return {
            ...synced,
            room_slug: room.slug,
            summary: synced.summary ?? "",
            published_at: synced.published_at ?? "",
          };
        }
      }

      const { client, usesPlatformDatabase } = await getRoomDatabase(room.id, room.slug);
      const query = client
        .from("chapters")
        .select("id, number, slug, title, summary, content, published_at")
        .eq("slug", data.chapterSlug)
        .not("published_at", "is", null);
      const { data: chapter, error } = usesPlatformDatabase
        ? await query.eq("room_id", room.id).maybeSingle()
        : await query.maybeSingle();
      if (error) throw new Error(`Could not load sanctuary chapter: ${error.message}`);
      if (!chapter) return null;
      return {
        ...chapter,
        room_slug: room.slug,
        summary: chapter.summary ?? "",
        published_at: chapter.published_at ?? "",
      };
    } catch (err) {
      if (data.roomSlug === PRIMARY_ROOM_SLUG) {
        const publicClient = getPublicFallbackClient();
        if (publicClient) {
          const { data: chapter, error } = await publicClient
            .from("chapters")
            .select("id, number, slug, title, summary, content, published_at")
            .eq("slug", data.chapterSlug)
            .not("published_at", "is", null)
            .maybeSingle();
          if (!error) {
            if (!chapter) return null;
            return {
              ...chapter,
              room_slug: PRIMARY_ROOM_SLUG,
              summary: chapter.summary ?? "",
              published_at: chapter.published_at ?? "",
            };
          }
        }
      }
      throw err;
    }
  });

/** Publishes a new chapter inside a sanctuary (author/owner only). */
export const createRoomChapter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        roomSlug: roomSlugSchema,
        number: z.number().int().positive(),
        slug: z
          .string()
          .trim()
          .min(1)
          .max(150)
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
        title: z.string().trim().min(1).max(240),
        summary: z.string().trim().max(2000).optional(),
        content: z.string().trim().min(1).max(200000),
      })
      .strict()
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const room = await assertRoomManager(
      context.supabase,
      data.roomSlug,
      context.userId,
      "Only this room's author can publish chapters.",
    );

    const { client, usesPlatformDatabase } = await getRoomDatabase(room.id, data.roomSlug);
    const chapterValues = {
      number: data.number,
      slug: data.slug,
      title: data.title,
      summary: data.summary || null,
      content: data.content,
      published_at: new Date().toISOString(),
    };
    const { data: chapter, error } = usesPlatformDatabase
      ? await client
          .from("chapters")
          .insert({ ...chapterValues, room_id: room.id })
          .select("id")
          .single()
      : await client.from("chapters").insert(chapterValues).select("id").single();
    if (error) throw new Error(`Could not publish chapter: ${error.message}`);
    if (!usesPlatformDatabase) {
      const { syncSanctuaryToPlatform } = await import("@/lib/room-sync.server");
      await syncSanctuaryToPlatform(room.id, data.roomSlug, context.supabase).catch(
        () => undefined,
      );
    }
    return chapter;
  });

/** Deletes a chapter from a sanctuary (author/owner only). */
export const deleteRoomChapter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ roomSlug: roomSlugSchema, chapterId: z.string().uuid() }).strict().parse(input),
  )
  .handler(async ({ data, context }) => {
    const room = await assertRoomManager(
      context.supabase,
      data.roomSlug,
      context.userId,
      "Only this room's author can delete chapters.",
    );

    const { client, usesPlatformDatabase } = await getRoomDatabase(room.id, data.roomSlug);
    const query = client.from("chapters").delete().eq("id", data.chapterId);
    const { error } = usesPlatformDatabase ? await query.eq("room_id", room.id) : await query;
    if (error) throw new Error(`Could not delete chapter: ${error.message}`);
    if (!usesPlatformDatabase) {
      const { syncSanctuaryToPlatform } = await import("@/lib/room-sync.server");
      await syncSanctuaryToPlatform(room.id, data.roomSlug, context.supabase).catch(
        () => undefined,
      );
    }
    return { deleted: true };
  });
