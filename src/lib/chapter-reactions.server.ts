import fs from "fs";
import path from "path";
import {
  CHAPTER_REACTIONS,
  createEmptyReactionCounts,
  type ChapterReactionSummary,
  type ReactionKey,
} from "./chapter-reactions";

// Fallback store shape: { [chapterId]: { [reactionKey]: string[] (actorIds) } }
type StoredReactions = Record<string, Partial<Record<ReactionKey, string[]>>>;

let memoryStore: StoredReactions = {};

function getStorePath(): string {
  const dir = path.resolve(process.cwd(), "data");
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {
      // ignore read-only environments
    }
  }
  return path.join(dir, "chapter-reactions.json");
}

function readLocalStore(): StoredReactions {
  try {
    const filePath = getStorePath();
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      if (parsed && typeof parsed === "object") {
        memoryStore = parsed as StoredReactions;
      }
    }
  } catch {
    // ignore read errors, use memoryStore
  }
  return memoryStore;
}

function writeLocalStore(store: StoredReactions): void {
  memoryStore = store;
  try {
    const filePath = getStorePath();
    fs.writeFileSync(filePath, JSON.stringify(store, null, 2), "utf-8");
  } catch {
    // ignore write errors in read-only serverless runtimes
  }
}

function summarizeLocal(chapterId: string, actorId?: string): ChapterReactionSummary {
  const store = readLocalStore();
  const chapterEntry = store[chapterId] ?? {};
  const counts = createEmptyReactionCounts();
  const userReactions: ReactionKey[] = [];

  for (const r of CHAPTER_REACTIONS) {
    const actors = Array.isArray(chapterEntry[r.key]) ? chapterEntry[r.key]! : [];
    counts[r.key] = actors.length;
    if (actorId && actors.includes(actorId)) {
      userReactions.push(r.key);
    }
  }
  return { counts, userReactions };
}

export async function fetchChapterReactionSummary(
  chapterId: string,
  actorId?: string
): Promise<ChapterReactionSummary> {
  // Try Supabase chapter_reactions table first if available
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as any)
      .from("chapter_reactions")
      .select("reaction, actor_id")
      .eq("chapter_id", chapterId);

    if (!error && Array.isArray(data)) {
      const counts = createEmptyReactionCounts();
      const userReactions = new Set<ReactionKey>();
      for (const row of data as Array<{ reaction: string; actor_id: string }>) {
        if (row.reaction in counts) {
          const key = row.reaction as ReactionKey;
          counts[key] += 1;
          if (actorId && row.actor_id === actorId) {
            userReactions.add(key);
          }
        }
      }
      return { counts, userReactions: Array.from(userReactions) };
    }
  } catch {
    // Fall back to local/memory store if table is not migrated yet
  }

  return summarizeLocal(chapterId, actorId);
}

export async function toggleChapterReactionRecord(
  chapterId: string,
  reaction: ReactionKey,
  actorId: string
): Promise<ChapterReactionSummary> {
  // Try Supabase chapter_reactions table first if available
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing, error: selErr } = await (supabaseAdmin as any)
      .from("chapter_reactions")
      .select("id")
      .eq("chapter_id", chapterId)
      .eq("actor_id", actorId)
      .eq("reaction", reaction)
      .maybeSingle();

    if (!selErr) {
      if (existing?.id) {
        await (supabaseAdmin as any).from("chapter_reactions").delete().eq("id", existing.id);
      } else {
        await (supabaseAdmin as any).from("chapter_reactions").insert({
          chapter_id: chapterId,
          actor_id: actorId,
          reaction,
        });
      }
      return fetchChapterReactionSummary(chapterId, actorId);
    }
  } catch {
    // Fall back to local/memory store
  }

  const store = readLocalStore();
  const chapterEntry = store[chapterId] ?? {};
  const currentActors = new Set(Array.isArray(chapterEntry[reaction]) ? chapterEntry[reaction] : []);

  if (currentActors.has(actorId)) {
    currentActors.delete(actorId);
  } else {
    currentActors.add(actorId);
  }

  store[chapterId] = {
    ...chapterEntry,
    [reaction]: Array.from(currentActors),
  };
  writeLocalStore(store);

  return summarizeLocal(chapterId, actorId);
}
