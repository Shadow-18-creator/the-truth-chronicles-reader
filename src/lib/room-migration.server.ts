import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { asRoomPlatformClient } from "@/lib/room-database.types";
import { invalidateRoomMemoryCache } from "@/lib/room-memory-cache.server";

export type MigrationSummary = {
  migratedChapters: number;
  migratedPersonas: number;
  migratedWatcherSources: number;
  migratedWatcherChunks: number;
  cleanedFromPlatform: boolean;
};

/**
 * Migrates an author's chapters (drafts + published), watcher config/sources/chunks,
 * and character personas from Main DB platform storage (`room_id = roomId`) into
 * their dedicated Author Supabase, then removes the migrated private data from Main DB
 * so BYOK content is no longer permanently stored on the platform.
 */
export async function migratePlatformDataToAuthorDb(params: {
  roomId: string;
  roomSlug: string;
  mainClient: SupabaseClient<Database>;
  authorClient: SupabaseClient<Database>;
}): Promise<MigrationSummary> {
  const mainDb = asRoomPlatformClient(params.mainClient);
  const authorDb = asRoomPlatformClient(params.authorClient);

  let migratedChapters = 0;
  let migratedPersonas = 0;
  let migratedWatcherSources = 0;
  let migratedWatcherChunks = 0;

  // 1. Migrate chapters (drafts + published)
  const { data: platformChapters } = await mainDb
    .from("chapters")
    .select("id, number, slug, title, summary, content, published_at, created_at, updated_at")
    .eq("room_id", params.roomId);

  if (platformChapters && platformChapters.length > 0) {
    const { error: chErr } = await authorDb
      .from("chapters")
      .upsert(platformChapters, { onConflict: "slug" });
    if (chErr) throw new Error(`Failed migrating chapters to Author DB: ${chErr.message}`);
    migratedChapters = platformChapters.length;
  }

  // 2. Migrate watcher_sources + watcher_chunks if present
  try {
    const { data: sources } = await (
      mainDb as unknown as {
        from: (t: "watcher_sources") => {
          select: (c: string) => {
            eq: (
              col: string,
              val: string,
            ) => Promise<{ data: Array<Record<string, unknown>> | null }>;
          };
        };
      }
    )
      .from("watcher_sources")
      .select("*")
      .eq("room_id", params.roomId);

    if (sources && sources.length > 0) {
      const cleanSources = sources.map(({ room_id: _r, ...rest }) => rest);
      await authorDb.from("watcher_sources").upsert(cleanSources as never);
      migratedWatcherSources = cleanSources.length;

      const sourceIds = sources.map((s) => String(s.id));
      const { data: chunks } = await mainDb
        .from("watcher_chunks")
        .select("id, source_id, chunk_index, content, embedding, created_at")
        .in("source_id", sourceIds);

      if (chunks && chunks.length > 0) {
        await authorDb.from("watcher_chunks").upsert(chunks as never);
        migratedWatcherChunks = chunks.length;
      }

      // Clean heavy Watcher data from Main DB
      const { error: delChunksErr } = await mainDb
        .from("watcher_chunks")
        .delete()
        .in("source_id", sourceIds);
      if (delChunksErr) {
        console.error(
          "[Sanctuary Migration] Failed deleting migrated watcher_chunks:",
          delChunksErr.message,
        );
        throw new Error(`Failed cleaning migrated watcher_chunks: ${delChunksErr.message}`);
      }
      const { error: delSourcesErr } = await mainDb
        .from("watcher_sources")
        .delete()
        .in("id", sourceIds);
      if (delSourcesErr) {
        console.error(
          "[Sanctuary Migration] Failed deleting migrated watcher_sources:",
          delSourcesErr.message,
        );
        throw new Error(`Failed cleaning migrated watcher_sources: ${delSourcesErr.message}`);
      }
    }
  } catch {
    // Platform DB may not have room_id on watcher_sources yet
  }

  // 3. Migrate character_personas if present
  try {
    const { data: personas } = await (
      mainDb as unknown as {
        from: (t: "character_personas") => {
          select: (c: string) => {
            eq: (
              col: string,
              val: string,
            ) => Promise<{ data: Array<Record<string, unknown>> | null }>;
          };
        };
      }
    )
      .from("character_personas")
      .select("*")
      .eq("room_id", params.roomId);

    if (personas && personas.length > 0) {
      const cleanPersonas = personas.map(({ room_id: _r, ...rest }) => rest);
      await (
        authorDb as unknown as {
          from: (t: "character_personas") => {
            upsert: (rows: unknown[], opts: { onConflict: string }) => Promise<unknown>;
          };
        }
      )
        .from("character_personas")
        .upsert(cleanPersonas, { onConflict: "character_id" });
      migratedPersonas = cleanPersonas.length;

      await (
        mainDb as unknown as {
          from: (t: "character_personas") => {
            delete: () => { eq: (col: string, val: string) => Promise<unknown> };
          };
        }
      )
        .from("character_personas")
        .delete()
        .eq("room_id", params.roomId);
    }
  } catch {
    // character_personas may not exist in Author DB yet
  }

  // 4. Clean migrated chapters from Main DB so BYOK content isn't permanently stored on platform
  if (migratedChapters > 0) {
    const { error: delChErr } = await mainDb.from("chapters").delete().eq("room_id", params.roomId);
    if (delChErr) {
      console.error(
        "[Sanctuary Migration] Failed deleting migrated chapters from Main DB:",
        delChErr.message,
      );
      throw new Error(`Failed cleaning migrated chapters: ${delChErr.message}`);
    }
  }

  invalidateRoomMemoryCache(params.roomSlug);
  invalidateRoomMemoryCache(params.roomId);

  return {
    migratedChapters,
    migratedPersonas,
    migratedWatcherSources,
    migratedWatcherChunks,
    cleanedFromPlatform: migratedChapters > 0 || migratedWatcherChunks > 0,
  };
}
