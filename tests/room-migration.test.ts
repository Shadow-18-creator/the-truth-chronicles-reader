import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { migratePlatformDataToAuthorDb } from "@/lib/room-migration.server";

function createInMemorySupabasePair(options?: { failAuthorPersonaUpsert?: boolean }) {
  const mainTables: Record<string, Array<Record<string, unknown>>> = {
    chapters: [
      {
        id: "ch-1",
        room_id: "room-1",
        number: 1,
        slug: "chapter-1",
        title: "One",
        summary: "Summary 1",
        content: "Content 1",
        published_at: "2026-01-01T00:00:00Z",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
    ],
    watcher_sources: [
      { id: "src-1", room_id: "room-1", title: "Lore 1", raw_text: "Mirror rule", kind: "text" },
    ],
    watcher_chunks: [
      { id: "chk-1", source_id: "src-1", chunk_index: 0, content: "Mirror rule", embedding: null },
    ],
    character_personas: [
      {
        character_id: "darius",
        room_id: "room-1",
        character_name: "Darius",
        raw_personality: "Quiet",
        event_context: "Archive",
        compiled_system_prompt: "You are Darius.",
        deployment_status: "deployed",
        updated_at: "2026-01-01T00:00:00Z",
      },
    ],
  };

  const authorTables: Record<string, Array<Record<string, unknown>>> = {
    chapters: [],
    watcher_sources: [],
    watcher_chunks: [],
    character_personas: [],
  };

  function makeClient(tables: Record<string, Array<Record<string, unknown>>>, isAuthor = false) {
    return {
      from: (table: string) => ({
        select: () => ({
          eq: async (col: string, val: string) => ({
            data: (tables[table] ?? []).filter((r) => r[col] === val),
            error: null,
          }),
          in: async (col: string, vals: string[]) => ({
            data: (tables[table] ?? []).filter((r) => vals.includes(String(r[col]))),
            error: null,
          }),
        }),
        upsert: async (rows: Array<Record<string, unknown>>) => {
          if (isAuthor && options?.failAuthorPersonaUpsert && table === "character_personas") {
            return { error: { message: "author db write rejected" } };
          }
          const dest = tables[table] ?? [];
          for (const row of rows) {
            const idKey = row.character_id ? "character_id" : row.slug ? "slug" : "id";
            const idx = dest.findIndex((d) => d[idKey] === row[idKey]);
            if (idx >= 0) dest[idx] = { ...row };
            else dest.push({ ...row });
          }
          tables[table] = dest;
          return { error: null };
        },
        delete: () => ({
          eq: async (col: string, val: string) => {
            tables[table] = (tables[table] ?? []).filter((r) => r[col] !== val);
            return { error: null };
          },
          in: async (col: string, vals: string[]) => {
            tables[table] = (tables[table] ?? []).filter((r) => !vals.includes(String(r[col])));
            return { error: null };
          },
        }),
      }),
    } as unknown as SupabaseClient<Database>;
  }

  return {
    mainTables,
    authorTables,
    mainClient: makeClient(mainTables, false),
    authorClient: makeClient(authorTables, true),
  };
}

describe("BYOK Platform -> Author DB Migration", () => {
  it("migrates chapters, watcher sources/chunks, and personas, preserves IDs, and cleans Main DB", async () => {
    const { mainTables, authorTables, mainClient, authorClient } = createInMemorySupabasePair();

    const summary = await migratePlatformDataToAuthorDb({
      roomId: "room-1",
      roomSlug: "sanctuary-one",
      mainClient,
      authorClient,
    });

    expect(summary).toEqual({
      migratedChapters: 1,
      migratedPersonas: 1,
      migratedWatcherSources: 1,
      migratedWatcherChunks: 1,
      cleanedFromPlatform: true,
      verified: true,
      warnings: [],
    });

    // Destination DB has all records with original IDs
    expect(authorTables.chapters[0]?.id).toBe("ch-1");
    expect(authorTables.watcher_sources[0]?.id).toBe("src-1");
    expect(authorTables.watcher_chunks[0]?.id).toBe("chk-1");
    expect(authorTables.character_personas[0]?.character_id).toBe("darius");

    // Main DB cleaned
    expect(mainTables.chapters).toHaveLength(0);
    expect(mainTables.watcher_sources).toHaveLength(0);
    expect(mainTables.watcher_chunks).toHaveLength(0);
    expect(mainTables.character_personas).toHaveLength(0);

    // Retrying migration is idempotent and does not duplicate records
    const retry = await migratePlatformDataToAuthorDb({
      roomId: "room-1",
      roomSlug: "sanctuary-one",
      mainClient,
      authorClient,
    });
    expect(retry.migratedChapters).toBe(0);
    expect(authorTables.chapters).toHaveLength(1);
  });

  it("preserves original Main DB personas if Author DB upsert fails", async () => {
    const { mainTables, authorTables, mainClient, authorClient } = createInMemorySupabasePair({
      failAuthorPersonaUpsert: true,
    });

    await expect(
      migratePlatformDataToAuthorDb({
        roomId: "room-1",
        roomSlug: "sanctuary-one",
        mainClient,
        authorClient,
      }),
    ).rejects.toThrow("Failed migrating character_personas to Author DB");

    expect(authorTables.character_personas).toHaveLength(0);
    expect(mainTables.character_personas).toHaveLength(1);
  });
});
