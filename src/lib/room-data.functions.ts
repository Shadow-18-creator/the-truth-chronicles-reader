import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { getRoomDatabase, PRIMARY_ROOM_SLUG } from "@/lib/room-integrations.server";

function getPublicFallbackClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const roomSlug = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

async function getPublishedRoom(slug: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: room, error } = await supabaseAdmin
    .from("rooms")
    .select("id, slug, title, author_name")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (error) throw new Error(`Could not resolve sanctuary: ${error.message}`);
  if (!room) throw new Error("This sanctuary is not published.");
  return room;
}

export const getRoomChapters = createServerFn({ method: "GET" })
  .inputValidator((input: { roomSlug: string }) => ({ roomSlug: roomSlug.parse(input.roomSlug) }))
  .handler(async ({ data }) => {
    try {
      const room = await getPublishedRoom(data.roomSlug);
      const { client, usesPlatformDatabase } = await getRoomDatabase(room.id, room.slug);
      const query = client
        .from("chapters")
        .select("id, number, slug, title, summary, published_at")
        .not("published_at", "is", null);
      const { data: chapters, error } = usesPlatformDatabase
        ? await query.eq("room_id", room.id).order("number", { ascending: true })
        : await query.order("number", { ascending: true });
      if (error) throw new Error(`Could not load sanctuary chapters: ${error.message}`);
      return (chapters ?? []).map((chapter) => ({
        ...chapter,
        room_slug: room.slug,
        summary: chapter.summary ?? "",
        content: "",
        published_at: chapter.published_at ?? "",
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
            return chapters.map((chapter) => ({
              ...chapter,
              room_slug: PRIMARY_ROOM_SLUG,
              summary: chapter.summary ?? "",
              content: "",
              published_at: chapter.published_at ?? "",
            }));
          }
        }
      }
      throw err;
    }
  });

export const getRoomChapter = createServerFn({ method: "GET" })
  .inputValidator((input: { roomSlug: string; chapterSlug: string }) => ({
    roomSlug: roomSlug.parse(input.roomSlug),
    chapterSlug: z.string().trim().min(1).max(150).parse(input.chapterSlug),
  }))
  .handler(async ({ data }) => {
    try {
      const room = await getPublishedRoom(data.roomSlug);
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

export const createRoomChapter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        roomSlug: roomSlug,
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
    const { data: room, error: roomError } = await context.supabase
      .from("rooms")
      .select("id, slug, author_id")
      .eq("slug", data.roomSlug)
      .maybeSingle();
    if (roomError) throw new Error(roomError.message);
    let canManage = Boolean(room && room.author_id === context.userId);
    if (room && !canManage && room.slug === "the-boy-who-saw-the-truth") {
      const { data, error } = await context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "admin",
      });
      if (error) throw new Error(`Could not verify sanctuary access: ${error.message}`);
      canManage = Boolean(data);
    }
    if (!room || !canManage) throw new Error("Only this room's author can publish chapters.");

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
    return chapter;
  });

export const deleteRoomChapter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        roomSlug: roomSlug,
        chapterId: z.string().uuid(),
      })
      .strict()
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: room, error: roomError } = await context.supabase
      .from("rooms")
      .select("id, slug, author_id")
      .eq("slug", data.roomSlug)
      .maybeSingle();
    if (roomError) throw new Error(roomError.message);
    let canManage = Boolean(room && room.author_id === context.userId);
    if (room && !canManage && room.slug === "the-boy-who-saw-the-truth") {
      const { data, error } = await context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "admin",
      });
      if (error) throw new Error(`Could not verify sanctuary access: ${error.message}`);
      canManage = Boolean(data);
    }
    if (!room || !canManage) throw new Error("Only this room's author can delete chapters.");

    const { client, usesPlatformDatabase } = await getRoomDatabase(room.id, data.roomSlug);
    const query = client.from("chapters").delete().eq("id", data.chapterId);
    const { error } = usesPlatformDatabase ? await query.eq("room_id", room.id) : await query;
    if (error) throw new Error(`Could not delete chapter: ${error.message}`);
    return { deleted: true };
  });
