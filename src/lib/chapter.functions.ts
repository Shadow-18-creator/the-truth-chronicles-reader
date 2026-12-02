import { createServerFn } from "@tanstack/react-start";
import { REACTION_KEYS, type ReactionKey } from "./chapter-reactions";

export const getAllChapterRatings = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("get_chapter_rating_stats");
  if (error) throw new Error(error.message);
  const map = new Map<string, { sum: number; count: number }>();
  for (const r of (data ?? []) as Array<{ chapter_id: string; avg_rating: number; rating_count: number }>) {
    map.set(r.chapter_id, { sum: Number(r.avg_rating) * Number(r.rating_count), count: Number(r.rating_count) });
  }
  return Object.fromEntries(map.entries());
});

export const getChapterRatingStats = createServerFn({ method: "GET" })
  .inputValidator((input: { chapterId: string }) => input)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin.rpc("get_chapter_rating_stat", { _chapter_id: data.chapterId });
    if (error) throw new Error(error.message);
    const row = (rows ?? [])[0] as { avg_rating: number | null; rating_count: number | null } | undefined;
    return { count: Number(row?.rating_count ?? 0), avg: row?.avg_rating != null ? Number(row.avg_rating) : 0 };
  });

export const getChapterReactions = createServerFn({ method: "GET" })
  .inputValidator((input: { chapterId: string; actorToken: string }) => {
    if (!input?.chapterId) throw new Error("Chapter ID is required");
    if (!input?.actorToken?.trim() || input.actorToken.length > 160) throw new Error("Invalid reaction identity");
    return input;
  })
  .handler(async ({ data }) => {
    const secret = process.env["CHAPTER_REACTION_TOKEN_SECRET"];
    if (!secret) throw new Error("Reaction identity service is unavailable.");
    const { verifyChapterReactionIdentity } = await import("./chapter-reaction-identity.server");
    const actorId = await verifyChapterReactionIdentity(secret, data.actorToken);
    if (!actorId) throw new Error("Invalid reaction identity");
    const { fetchChapterReactionSummary } = await import("./chapter-reactions.server");
    return fetchChapterReactionSummary(data.chapterId, actorId);
  });

export const getChapterReactionIdentity = createServerFn({ method: "GET" })
  .inputValidator((input: { token?: string }) => {
    if (input?.token && input.token.length > 160) throw new Error("Invalid reaction identity");
    return input;
  })
  .handler(async ({ data }) => {
    const secret = process.env["CHAPTER_REACTION_TOKEN_SECRET"];
    if (!secret) throw new Error("Reaction identity service is unavailable.");
    const { createChapterReactionIdentity } = await import("./chapter-reaction-identity.server");
    return createChapterReactionIdentity(secret, data.token);
  });

export const toggleChapterReaction = createServerFn({ method: "POST" })
  .inputValidator((input: { chapterId: string; reaction: ReactionKey; actorToken: string }) => {
    if (!input?.chapterId) throw new Error("Chapter ID is required");
    if (!REACTION_KEYS.has(input?.reaction)) throw new Error("Invalid reaction");
    if (!input?.actorToken?.trim() || input.actorToken.length > 160) throw new Error("Invalid reaction identity");
    return input;
  })
  .handler(async ({ data }) => {
    const secret = process.env["CHAPTER_REACTION_TOKEN_SECRET"];
    if (!secret) throw new Error("Reaction identity service is unavailable.");
    const { verifyChapterReactionIdentity } = await import("./chapter-reaction-identity.server");
    const actorId = await verifyChapterReactionIdentity(secret, data.actorToken);
    if (!actorId) throw new Error("Invalid reaction identity");
    const { toggleChapterReactionRecord } = await import("./chapter-reactions.server");
    return toggleChapterReactionRecord(data.chapterId, data.reaction, actorId);
  });
