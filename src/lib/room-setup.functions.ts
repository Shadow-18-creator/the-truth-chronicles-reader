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
import { SANCTUARY_THEME_IDS } from "@/lib/sanctuary-themes";

const createRoomSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    authorName: z.string().trim().min(2).max(80),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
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
      console.error("Could not create sanctuary:", error.message);
      throw new Error("Could not create sanctuary. That slug may already be in use.");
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
        status: data.status ?? "published",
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

const updateThemeSchema = z
  .object({
    roomSlug: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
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
      const lower = roomErr.message.toLowerCase();
      console.error("Could not load sanctuary for theme update:", roomErr.message);
      if (
        lower.includes("could not find the table") ||
        lower.includes("pgrst205") ||
        lower.includes('relation "public.rooms" does not exist')
      ) {
        throw new Error(
          "The rooms table is missing in Supabase. Run the multi_room_super_platform and sanctuary_themes migrations.",
        );
      }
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
        console.error("Could not auto-register primary sanctuary:", createErr?.message);
        throw new Error(
          "Could not save sanctuary theme. Ensure the sanctuary_themes migration has been applied.",
        );
      }
      return { slug: created.slug, themeId: data.themeId };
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
      console.error("Could not update sanctuary theme:", updErr.message);
      throw new Error(
        "Could not save sanctuary theme. Ensure the sanctuary_themes migration has been applied.",
      );
    }

    return { slug: room.slug, themeId: data.themeId };
  });
