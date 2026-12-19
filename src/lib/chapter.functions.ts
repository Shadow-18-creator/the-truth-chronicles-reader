import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getAllChapterRatings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("get_chapter_rating_stats");
    if (error) throw new Error(error.message);
    const map = new Map<string, { sum: number; count: number }>();
    for (const rating of data ?? []) {
      map.set(rating.chapter_id, {
        sum: Number(rating.avg_rating) * Number(rating.rating_count),
        count: Number(rating.rating_count),
      });
    }
    return Object.fromEntries(map.entries());
  });

export const getChapterRatingStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { chapterId: string }) =>
    z.object({ chapterId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("get_chapter_rating_stat", {
      _chapter_id: data.chapterId,
    });
    if (error) throw new Error(error.message);
    const row = (rows ?? [])[0] as
      { avg_rating: number | null; rating_count: number | null } | undefined;
    return {
      count: Number(row?.rating_count ?? 0),
      avg: row?.avg_rating != null ? Number(row.avg_rating) : 0,
    };
  });
