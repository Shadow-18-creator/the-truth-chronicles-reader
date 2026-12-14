import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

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

async function assertSuperAdmin(supabase: SupabaseClient<Database>, userId: string) {
  const { data: isAdmin, error: adminErr } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  if (!adminErr && isAdmin === true) return;

  const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);

  const ok = (roles ?? []).some(
    (r) => String(r.role) === "admin" || String(r.role) === "super_admin",
  );
  if (!ok) throw new Error("Forbidden: Super Admin access required.");
}

export const createRoomForAuthor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createRoomSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: room, error } = await context.supabase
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

    if (error) throw new Error(`Could not create sanctuary: ${error.message}`);
    return room;
  });

export const listRegisteredUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("profiles")
      .select("id, username, display_name")
      .order("username", { ascending: true });
    if (error) throw new Error(`Could not load users: ${error.message}`);
    return data ?? [];
  });

export const superAdminCreateSanctuary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => superAdminCreateSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const ownerId = data.ownerUserId || context.userId;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: room, error } = await supabaseAdmin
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

    // Provision a dedicated Author Chat Room for this sanctuary
    const authorChatSlug = `author-${room.slug}`;
    await supabaseAdmin.from("chat_rooms").upsert(
      {
        slug: authorChatSlug,
        name: `${room.title} — Author Room`,
        description: `Private sanctuary hall for readers and ${data.authorName}.`,
        kind: "author",
      },
      { onConflict: "slug" },
    );

    return room;
  });

export const assignSanctuaryOwner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => assignOwnerSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const updates: { author_id: string; author_name?: string } = {
      author_id: data.ownerUserId,
    };
    if (data.authorName) {
      updates.author_name = data.authorName;
    }

    const { data: updated, error } = await supabaseAdmin
      .from("rooms")
      .update(updates)
      .eq("id", data.roomId)
      .select("id, slug, author_id, author_name")
      .single();

    if (error) throw new Error(`Could not assign sanctuary owner: ${error.message}`);
    return updated;
  });
