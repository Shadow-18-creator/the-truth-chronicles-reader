import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  assertAdminOrSuperAdmin,
  canManageSanctuary,
  getAdminOrUserClient,
  hasAdminRole,
} from "@/lib/room-access.server";
import { asRoomPlatformClient } from "@/lib/room-database.types";
import { normalizeSanctuarySlug, SANCTUARY_SLUG_REGEX } from "@/lib/slug";
import {
  DEFAULT_SANCTUARY_THEME_ID,
  normalizeSanctuaryThemeId,
  SANCTUARY_THEME_IDS,
  type SanctuaryThemeId,
} from "@/lib/sanctuary-themes";

const createRoomSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    authorName: z.string().trim().min(2).max(80),
    slug: z
      .string()
      .transform(normalizeSanctuarySlug)
      .pipe(z.string().min(2).max(80).regex(SANCTUARY_SLUG_REGEX)),
    description: z.string().trim().max(600).optional(),
    genre: z.string().trim().max(80).optional(),
  })
  .strict();

const superAdminCreateSchema = createRoomSchema.extend({
  ownerUserId: z.string().uuid().optional(),
  status: z.enum(["published", "draft"]).optional(),
});

const assignOwnerSchema = z
  .object({
    roomId: z.string().uuid(),
    ownerUserId: z.string().uuid(),
    authorName: z.string().trim().min(2).max(80).optional(),
  })
  .strict();

/** Creates a private draft sanctuary owned by the authenticated author. */
export const createRoomForAuthor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createRoomSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: room, error } = await asRoomPlatformClient(context.supabase)
      .from("rooms")
      .insert({
        title: data.title,
        author_name: data.authorName,
        slug: data.slug,
        description: data.description || null,
        genre: data.genre || "Fantasy",
        author_id: context.userId,
        status: "draft",
        is_featured: false,
      })
      .select("id, slug")
      .single();

    if (error) {
      console.error("Could not create sanctuary:", error.code, error.message);
      if (error.code === "23505") {
        throw new Error(
          `The slug "${data.slug}" is already in use. Please enter a different URL slug.`,
        );
      }
      if (isMissingRoomsOrThemeError(error.message)) {
        throw new Error(
          "The rooms table is missing in Supabase. Run supabase/upgrade-sanctuary-platform.sql in your SQL Editor first.",
        );
      }
      throw new Error(`Could not create sanctuary: ${error.message}`);
    }
    return room;
  });

/** Lists registered user profiles for Super Admin sanctuary owner assignment. */
export const listRegisteredUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdminOrSuperAdmin(
      context.supabase,
      context.userId,
      "Forbidden: Super Admin access required.",
    );
    const { data, error } = await context.supabase
      .from("profiles")
      .select("id, username, display_name")
      .order("username", { ascending: true });
    if (error) {
      console.error("Could not load users:", error.message);
      throw new Error("Could not load registered users right now.");
    }
    return data ?? [];
  });

/** Spawns a new sanctuary as Super Admin, assigns its owner, and provisions its Author Room. */
export const superAdminCreateSanctuary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => superAdminCreateSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdminOrSuperAdmin(
      context.supabase,
      context.userId,
      "Forbidden: Super Admin access required.",
    );
    const ownerId = data.ownerUserId || context.userId;

    const db = await getAdminOrUserClient(context.supabase);
    const { data: room, error } = await db
      .from("rooms")
      .insert({
        title: data.title,
        author_name: data.authorName,
        slug: data.slug,
        description: data.description || null,
        genre: data.genre || "Mystic Fantasy",
        author_id: ownerId,
        status: data.status ?? "draft",
        is_featured: false,
      })
      .select("id, slug, title, author_id")
      .single();

    if (error) throw new Error(`Could not create sanctuary: ${error.message}`);

    try {
      await db.from("chat_rooms").upsert(
        {
          slug: `author-${room.slug}`,
          name: `${room.title} — Author Room`,
          description: `Private sanctuary hall for readers and ${data.authorName}.`,
          kind: "author",
        },
        { onConflict: "slug" },
      );
    } catch {
      // Author room will be provisioned on first visit if RLS restricts client inserts
    }

    return room;
  });

/** Reassigns ownership (`author_id` and optional `author_name`) of an existing sanctuary. */
export const assignSanctuaryOwner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => assignOwnerSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdminOrSuperAdmin(
      context.supabase,
      context.userId,
      "Forbidden: Super Admin access required.",
    );
    const db = await getAdminOrUserClient(context.supabase);

    const updates: { author_id: string; author_name?: string } = { author_id: data.ownerUserId };
    if (data.authorName) updates.author_name = data.authorName;

    const { data: updated, error } = await db
      .from("rooms")
      .update(updates)
      .eq("id", data.roomId)
      .select("id, slug, author_id, author_name")
      .single();

    if (error) throw new Error(`Could not assign sanctuary owner: ${error.message}`);
    return updated;
  });

/** Registers "The Boy Who Saw The Truth" sanctuary under the current Super Admin's name and ID. */
export const claimPrimarySanctuary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdminOrSuperAdmin(
      context.supabase,
      context.userId,
      "Forbidden: Super Admin access required.",
    );
    const db = await getAdminOrUserClient(context.supabase);
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("display_name, username")
      .eq("id", context.userId)
      .maybeSingle();

    const ownerName = profile?.display_name?.trim() || profile?.username?.trim() || "Super Admin";

    const { data: room, error } = await db
      .from("rooms")
      .upsert(
        {
          slug: "the-boy-who-saw-the-truth",
          title: "The Boy Who Saw The Truth",
          author_name: ownerName,
          author_id: context.userId,
          description:
            "A serial novel of veils and shadows. Journey with the seeker through mystical halls, hidden lore, and forgotten truths.",
          genre: "Mystic Lore",
          tags: ["Mystic", "Dark Fantasy", "Veils", "Lore"],
          is_featured: true,
          status: "published",
        },
        { onConflict: "slug" },
      )
      .select("id, slug, author_id, author_name")
      .single();

    if (error) throw new Error(`Could not register primary sanctuary: ${error.message}`);
    return room;
  });

const SANCTUARY_THEME_SOURCE_KIND = "sanctuary_theme";

const roomSlugSchema = z
  .object({
    roomSlug: z
      .string()
      .transform(normalizeSanctuarySlug)
      .pipe(z.string().min(1).max(100).regex(SANCTUARY_SLUG_REGEX)),
  })
  .strict();

function isMissingRoomsOrThemeError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("could not find the table") ||
    lower.includes("pgrst205") ||
    lower.includes('relation "public.rooms" does not exist') ||
    (lower.includes("theme_id") && (lower.includes("does not exist") || lower.includes("schema")))
  );
}

function parseSavedTheme(rawText: string | null | undefined): SanctuaryThemeId | null {
  if (!rawText) return null;
  try {
    const parsed = JSON.parse(rawText) as { themeId?: unknown };
    return typeof parsed?.themeId === "string" ? normalizeSanctuaryThemeId(parsed.themeId) : null;
  } catch {
    return null;
  }
}

type WatcherSourcesClient = {
  from: (table: "watcher_sources") => {
    select: (cols: string) => {
      eq: (
        col: string,
        val: string,
      ) => {
        eq: (
          col2: string,
          val2: string,
        ) => {
          order: (
            col3: string,
            opts: { ascending: boolean },
          ) => {
            limit: (n: number) => {
              maybeSingle: () => Promise<{
                data: { id?: string; raw_text?: string } | null;
                error: { message: string } | null;
              }>;
            };
          };
        };
      };
    };
    insert: (vals: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
    update: (vals: Record<string, unknown>) => {
      eq: (col: string, val: string) => Promise<{ error: { message: string } | null }>;
    };
  };
};

async function saveThemeFallback(
  db: unknown,
  roomSlug: string,
  themeId: SanctuaryThemeId,
  userId: string,
): Promise<void> {
  const client = db as WatcherSourcesClient;
  const now = new Date().toISOString();
  const payload = JSON.stringify({ roomSlug, themeId, updatedBy: userId, updatedAt: now });

  const { data: existing, error: findErr } = await client
    .from("watcher_sources")
    .select("id")
    .eq("kind", SANCTUARY_THEME_SOURCE_KIND)
    .eq("source_url", roomSlug)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (findErr) {
    throw new Error(`Could not look up saved theme record: ${findErr.message}`);
  }

  if (existing?.id) {
    const { error: updErr } = await client
      .from("watcher_sources")
      .update({
        title: `Sanctuary Theme: ${roomSlug}`,
        raw_text: payload,
        status: "ready",
        updated_at: now,
      })
      .eq("id", existing.id);
    if (updErr) throw new Error(`Could not update sanctuary theme: ${updErr.message}`);
    return;
  }

  const { error: insErr } = await client.from("watcher_sources").insert({
    kind: SANCTUARY_THEME_SOURCE_KIND,
    title: `Sanctuary Theme: ${roomSlug}`,
    source_url: roomSlug,
    raw_text: payload,
    status: "ready",
    chunk_count: 0,
    created_by: userId,
    updated_at: now,
  });
  if (insErr) throw new Error(`Could not save sanctuary theme: ${insErr.message}`);
}

/** Public read of a sanctuary's active Swift-mode theme (rooms.theme_id, with watcher_sources fallback). */
export const getSanctuaryTheme = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => roomSlugSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    try {
      const { data: room, error: roomErr } = await (
        supabaseAdmin as unknown as {
          from: (t: "rooms") => {
            select: (cols: string) => {
              eq: (
                col: string,
                val: string,
              ) => {
                maybeSingle: () => Promise<{
                  data: { theme_id?: string | null } | null;
                  error: { message: string } | null;
                }>;
              };
            };
          };
        }
      )
        .from("rooms")
        .select("theme_id")
        .eq("slug", data.roomSlug)
        .maybeSingle();

      if (!roomErr && room?.theme_id) {
        return {
          roomSlug: data.roomSlug,
          themeId: normalizeSanctuaryThemeId(room.theme_id),
          storage: "rooms" as const,
        };
      }
    } catch {
      // Fall through to watcher_sources lookup.
    }

    try {
      const { data: saved } = await (supabaseAdmin as unknown as WatcherSourcesClient)
        .from("watcher_sources")
        .select("raw_text")
        .eq("kind", SANCTUARY_THEME_SOURCE_KIND)
        .eq("source_url", data.roomSlug)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const parsed = parseSavedTheme(saved?.raw_text);
      if (parsed) {
        return { roomSlug: data.roomSlug, themeId: parsed, storage: "watcher_sources" as const };
      }
    } catch {
      // Fall back to default theme if admin env vars are unavailable.
    }

    return {
      roomSlug: data.roomSlug,
      themeId: DEFAULT_SANCTUARY_THEME_ID,
      storage: "default" as const,
    };
  });

const updateThemeSchema = z
  .object({
    roomSlug: z
      .string()
      .transform(normalizeSanctuarySlug)
      .pipe(z.string().min(1).max(100).regex(SANCTUARY_SLUG_REGEX)),
    themeId: z.enum(SANCTUARY_THEME_IDS),
  })
  .strict();

/** Updates the uniform Swift-mode visual theme for a sanctuary (owner or Super Admin only). */
export const updateSanctuaryTheme = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => updateThemeSchema.parse(input))
  .handler(async ({ data, context }) => {
    const isPlatformAdmin = await hasAdminRole(context.supabase, context.userId);
    let db = await getAdminOrUserClient(context.supabase);

    let { data: room, error: roomErr } = await db
      .from("rooms")
      .select("id, slug, author_id")
      .eq("slug", data.roomSlug)
      .maybeSingle();

    if (roomErr && db !== asRoomPlatformClient(context.supabase)) {
      console.warn(
        "Admin rooms lookup failed during theme update, retrying with caller client:",
        roomErr.message,
      );
      db = asRoomPlatformClient(context.supabase);
      const retry = await db
        .from("rooms")
        .select("id, slug, author_id")
        .eq("slug", data.roomSlug)
        .maybeSingle();
      room = retry.data;
      roomErr = retry.error;
    }

    if (roomErr) {
      if (isMissingRoomsOrThemeError(roomErr.message)) {
        if (!isPlatformAdmin) {
          throw new Error(
            "Forbidden: only the Super Admin can save themes while the rooms table is unavailable.",
          );
        }
        const adminDb = await getAdminOrUserClient(context.supabase);
        await saveThemeFallback(adminDb, data.roomSlug, data.themeId, context.userId);
        return {
          slug: data.roomSlug,
          themeId: data.themeId,
          storage: "watcher_sources" as const,
        };
      }
      console.error("Could not load sanctuary for theme update:", roomErr.message);
      throw new Error(`Could not load sanctuary right now: ${roomErr.message}`);
    }

    if (!room && isPlatformAdmin && data.roomSlug === "the-boy-who-saw-the-truth") {
      const { data: profile } = await context.supabase
        .from("profiles")
        .select("display_name, username")
        .eq("id", context.userId)
        .maybeSingle();
      const ownerName = profile?.display_name?.trim() || profile?.username?.trim() || "Super Admin";
      const { data: created, error: createErr } = await (
        db as unknown as {
          from: (t: "rooms") => {
            upsert: (
              vals: Record<string, unknown>,
              opts: { onConflict: string },
            ) => {
              select: (cols: string) => {
                single: () => Promise<{
                  data: { id: string; slug: string; author_id: string | null } | null;
                  error: { message: string } | null;
                }>;
              };
            };
          };
        }
      )
        .from("rooms")
        .upsert(
          {
            slug: "the-boy-who-saw-the-truth",
            title: "The Boy Who Saw The Truth",
            author_name: ownerName,
            author_id: context.userId,
            description:
              "A serial novel of veils and shadows. Journey with the seeker through mystical halls, hidden lore, and forgotten truths.",
            genre: "Dark Fantasy",
            tags: ["chronicle", "mystery", "magic", "prophecy"],
            is_featured: true,
            status: "published",
            theme_id: data.themeId,
          },
          { onConflict: "slug" },
        )
        .select("id, slug, author_id")
        .single();

      if (createErr || !created) {
        if (createErr && isMissingRoomsOrThemeError(createErr.message)) {
          await saveThemeFallback(db, data.roomSlug, data.themeId, context.userId);
          return {
            slug: data.roomSlug,
            themeId: data.themeId,
            storage: "watcher_sources" as const,
          };
        }
        console.error("Could not auto-register primary sanctuary:", createErr?.message);
        throw new Error(`Could not save sanctuary theme: ${createErr?.message ?? "unknown error"}`);
      }
      return { slug: created.slug, themeId: data.themeId, storage: "rooms" as const };
    }

    if (
      !room ||
      (!isPlatformAdmin && !(await canManageSanctuary(context.supabase, room, context.userId)))
    ) {
      throw new Error("Forbidden: only the sanctuary owner or Super Admin can change this theme.");
    }

    const { error: updErr } = await (
      db as unknown as {
        from: (t: "rooms") => {
          update: (vals: { theme_id: string }) => {
            eq: (col: string, val: string) => Promise<{ error: { message: string } | null }>;
          };
        };
      }
    )
      .from("rooms")
      .update({ theme_id: data.themeId })
      .eq("id", room.id);

    if (updErr) {
      if (isMissingRoomsOrThemeError(updErr.message)) {
        await saveThemeFallback(db, data.roomSlug, data.themeId, context.userId);
        return {
          slug: data.roomSlug,
          themeId: data.themeId,
          storage: "watcher_sources" as const,
        };
      }
      console.error("Could not update sanctuary theme:", updErr.message);
      throw new Error(`Could not save sanctuary theme: ${updErr.message}`);
    }

    return { slug: room.slug, themeId: data.themeId, storage: "rooms" as const };
  });
