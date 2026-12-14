import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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
