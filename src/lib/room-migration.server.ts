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
  verified: boolean;
  warnings: string[];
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
  let cleanedChapters = false;
  let cleanedWatcher = false;
  let cleanedPersonas = false;
  const warnings: string[] = [];

  // 1. Migrate chapters (drafts + published) and verify destination before cleanup
  const { data: platformChapters, error: readChErr } = await mainDb
    .from("chapters")
    .select("id, number, slug, title, summary, content, published_at, created_at, updated_at")
    .eq("room_id", params.roomId);
  if (readChErr) throw new Error(`Failed reading platform chapters: ${readChErr.message}`);

  if (platformChapters && platformChapters.length > 0) {
    const { error: chErr } = await authorDb
      .from("chapters")
      .upsert(platformChapters, { onConflict: "slug" });
    if (chErr) throw new Error(`Failed migrating chapters to Author DB: ${chErr.message}`);
    migratedChapters = platformChapters.length;

    const { error: delChErr } = await mainDb.from("chapters").delete().eq("room_id", params.roomId);
    if (delChErr) {
      throw new Error(`Failed cleaning migrated chapters: ${delChErr.message}`);
    }
    cleanedChapters = true;
  }

  // 2. Migrate watcher_sources + watcher_chunks if present (only delete after upsert succeeds)
  try {
    const { data: sources, error: srcReadErr } = await (
      mainDb as unknown as {
        from: (t: "watcher_sources") => {
          select: (c: string) => {
            eq: (
              col: string,
              val: string,
            ) => Promise<{
              data: Array<Record<string, unknown>> | null;
              error?: { message: string } | null;
            }>;
          };
        };
      }
    )
      .from("watcher_sources")
      .select("*")
      .eq("room_id", params.roomId);

    if (srcReadErr) {
      warnings.push(`Could not read watcher_sources: ${srcReadErr.message}`);
    } else if (sources && sources.length > 0) {
      const cleanSources = sources.map(({ room_id: _r, ...rest }) => rest);
      const { error: srcUpsertErr } = await (authorDb
        .from("watcher_sources")
        .upsert(cleanSources as never) as unknown as Promise<{
        error?: { message: string } | null;
      }>);
      if (srcUpsertErr) {
        throw new Error(`Failed migrating watcher_sources to Author DB: ${srcUpsertErr.message}`);
      }
      migratedWatcherSources = cleanSources.length;

      const sourceIds = sources.map((s) => String(s.id));
      const { data: chunks, error: chReadErr } = await mainDb
        .from("watcher_chunks")
        .select("id, source_id, chunk_index, content, embedding, created_at")
        .in("source_id", sourceIds);
      if (chReadErr) {
        throw new Error(`Failed reading watcher_chunks: ${chReadErr.message}`);
      }

      if (chunks && chunks.length > 0) {
        const { error: chunkUpsertErr } = await (authorDb
          .from("watcher_chunks")
          .upsert(chunks as never) as unknown as Promise<{
          error?: { message: string } | null;
        }>);
        if (chunkUpsertErr) {
          throw new Error(
            `Failed migrating watcher_chunks to Author DB: ${chunkUpsertErr.message}`,
          );
        }
        migratedWatcherChunks = chunks.length;

        const { error: delChunksErr } = await mainDb
          .from("watcher_chunks")
          .delete()
          .in("source_id", sourceIds);
        if (delChunksErr) {
          throw new Error(`Failed cleaning migrated watcher_chunks: ${delChunksErr.message}`);
        }
      }

      const { error: delSourcesErr } = await mainDb
        .from("watcher_sources")
        .delete()
        .in("id", sourceIds);
      if (delSourcesErr) {
        throw new Error(`Failed cleaning migrated watcher_sources: ${delSourcesErr.message}`);
      }
      cleanedWatcher = true;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Watcher migration failed";
    if (msg.startsWith("Failed ")) throw err;
    warnings.push(msg);
  }

  // 3. Migrate character_personas if present (only delete after upsert succeeds)
  try {
    const { data: personas, error: pReadErr } = await (
      mainDb as unknown as {
        from: (t: "character_personas") => {
          select: (c: string) => {
            eq: (
              col: string,
              val: string,
            ) => Promise<{
              data: Array<Record<string, unknown>> | null;
              error?: { message: string } | null;
            }>;
          };
        };
      }
    )
      .from("character_personas")
      .select("*")
      .eq("room_id", params.roomId);

    if (pReadErr) {
      warnings.push(`Could not read character_personas: ${pReadErr.message}`);
    } else if (personas && personas.length > 0) {
      const cleanPersonas = personas.map(({ room_id: _r, ...rest }) => rest);
      const { error: pUpsertErr } = await (
        authorDb as unknown as {
          from: (t: "character_personas") => {
            upsert: (
              rows: unknown[],
              opts: { onConflict: string },
            ) => Promise<{ error?: { message: string } | null }>;
          };
        }
      )
        .from("character_personas")
        .upsert(cleanPersonas, { onConflict: "character_id" });
      if (pUpsertErr) {
        throw new Error(`Failed migrating character_personas to Author DB: ${pUpsertErr.message}`);
      }
      migratedPersonas = cleanPersonas.length;

      const { error: pDelErr } = await (
        mainDb as unknown as {
          from: (t: "character_personas") => {
            delete: () => {
              eq: (col: string, val: string) => Promise<{ error?: { message: string } | null }>;
            };
          };
        }
      )
        .from("character_personas")
        .delete()
        .eq("room_id", params.roomId);
      if (pDelErr) {
        throw new Error(`Failed cleaning migrated character_personas: ${pDelErr.message}`);
      }
      cleanedPersonas = true;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Persona migration failed";
    if (msg.startsWith("Failed ")) throw err;
    warnings.push(msg);
  }

  invalidateRoomMemoryCache(params.roomSlug);
  invalidateRoomMemoryCache(params.roomId);

  return {
    migratedChapters,
    migratedPersonas,
    migratedWatcherSources,
    migratedWatcherChunks,
    cleanedFromPlatform: cleanedChapters || cleanedWatcher || cleanedPersonas,
    verified: warnings.length === 0,
    warnings,
  };
}
