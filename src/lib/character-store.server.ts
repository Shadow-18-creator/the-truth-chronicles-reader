import fs from "node:fs";
import path from "node:path";

export interface CompiledCharacter {
  character_id: string;
  character_name: string;
  raw_personality: string;
  event_context: string;
  compiled_system_prompt: string;
  deployment_status: string;
  updated_at: string;
  room_slug?: string;
}

const PERSONA_SOURCE_KIND = "character_persona";

const DEFAULT_DARIUS_PROMPT =
  "You are Darius, the boy who sees beyond the veil of physical appearances. You are introspective, cautious with your words, and deeply loyal to the truth even when it brings sorrow. Speak softly, with gravity and quiet wonder, referencing mirrors, hidden glyphs, and the weight of unspoken memory. Never break character, and never reveal secrets beyond what a seeker has earned.";

const DEFAULT_CHARACTERS: CompiledCharacter[] = [
  {
    character_id: "darius",
    character_name: "Darius — The Silent Seeker",
    raw_personality:
      "Introspective, observant, speaks softly with heavy melancholy. Sees beyond physical veils. Unflinchingly loyal to truth, cautious with words.",
    event_context:
      "Stands inside the ruined archive of mirrors after discovering that his childhood journal contains glyphs he does not remember carving.",
    compiled_system_prompt: DEFAULT_DARIUS_PROMPT,
    deployment_status: "deployed",
    updated_at: "2026-01-01T00:00:00.000Z",
    room_slug: "the-boy-who-saw-the-truth",
  },
];

const memoryStore = new Map<string, CompiledCharacter>(
  DEFAULT_CHARACTERS.map((c) => [c.character_id, c]),
);

function getStorePath(): string {
  return path.join(process.cwd(), ".lovable", "character-personas.json");
}

function readLocalStore(): CompiledCharacter[] {
  try {
    const filePath = getStorePath();
    if (!fs.existsSync(filePath)) return Array.from(memoryStore.values());
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as CompiledCharacter[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return Array.from(memoryStore.values());
    }
    for (const item of parsed) {
      if (item?.character_id) {
        memoryStore.set(item.character_id.toLowerCase(), item);
      }
    }
    return Array.from(memoryStore.values());
  } catch {
    return Array.from(memoryStore.values());
  }
}

function writeLocalStore(list: CompiledCharacter[]): void {
  try {
    const filePath = getStorePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(list, null, 2), "utf8");
  } catch {
    // Ignore read-only filesystem errors in serverless environments
  }
}

export function saveCompiledCharacter(character: CompiledCharacter): CompiledCharacter[] {
  const normalizedId = character.character_id.trim().toLowerCase();
  const entry: CompiledCharacter = {
    ...character,
    character_id: normalizedId,
    updated_at: character.updated_at || new Date().toISOString(),
  };
  readLocalStore();
  memoryStore.set(normalizedId, entry);
  const list = Array.from(memoryStore.values());
  writeLocalStore(list);
  return list;
}

export function getCompiledCharacter(characterId: string): CompiledCharacter | undefined {
  const normalized = characterId.trim().toLowerCase();
  readLocalStore();
  return memoryStore.get(normalized);
}

function parsePersonaFromWatcherRow(row: {
  title: string;
  source_url: string | null;
  raw_text: string;
  updated_at: string;
}): CompiledCharacter | null {
  try {
    const parsed = JSON.parse(row.raw_text) as CompiledCharacter;
    if (parsed?.character_id && parsed?.compiled_system_prompt) {
      return parsed;
    }
  } catch {
    // ignore malformed json
  }
  return null;
}

type CharacterPersonasClient = {
  from: (table: "character_personas") => {
    select: (cols: string) => {
      order: (
        col: string,
        opts: { ascending: boolean },
      ) => Promise<{ data: CompiledCharacter[] | null; error: { message: string } | null }>;
      eq: (
        col: string,
        val: string,
      ) => {
        maybeSingle: () => Promise<{
          data: CompiledCharacter | null;
          error: { message: string } | null;
        }>;
      };
    };
    upsert: (
      row: Omit<CompiledCharacter, "room_slug">,
      opts: { onConflict: string },
    ) => Promise<{ error: { message: string } | null }>;
  };
};

export async function listCompiledCharactersAsync(roomSlug?: string): Promise<CompiledCharacter[]> {
  const merged = new Map<string, CompiledCharacter>();
  for (const item of readLocalStore()) {
    merged.set(item.character_id.toLowerCase(), item);
  }

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: dedicatedRows, error: dedicatedErr } = await (
      supabaseAdmin as unknown as CharacterPersonasClient
    )
      .from("character_personas")
      .select("*")
      .order("updated_at", { ascending: false });

    if (!dedicatedErr && Array.isArray(dedicatedRows)) {
      for (const row of dedicatedRows) {
        if (row?.character_id) {
          merged.set(row.character_id.toLowerCase(), row);
        }
      }
    }

    const { data: sourceRows, error: sourceErr } = await supabaseAdmin
      .from("watcher_sources")
      .select("title, source_url, raw_text, updated_at")
      .eq("kind", PERSONA_SOURCE_KIND)
      .order("updated_at", { ascending: false });

    if (!sourceErr && Array.isArray(sourceRows)) {
      for (const row of sourceRows) {
        const parsed = parsePersonaFromWatcherRow(row);
        if (parsed) {
          merged.set(parsed.character_id.toLowerCase(), parsed);
        }
      }
    }
  } catch (err) {
    console.warn("Failed to list character personas from Supabase:", err);
  }

  const all = Array.from(merged.values());
  if (!roomSlug) return all;
  return all.filter((c) => !c.room_slug || c.room_slug === roomSlug);
}

export async function getCompiledCharacterAsync(
  characterId: string,
): Promise<CompiledCharacter | undefined> {
  const normalized = characterId.trim().toLowerCase();
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: dedicatedRow, error: dedicatedErr } = await (
      supabaseAdmin as unknown as CharacterPersonasClient
    )
      .from("character_personas")
      .select("*")
      .eq("character_id", normalized)
      .maybeSingle();

    if (!dedicatedErr && dedicatedRow) {
      return dedicatedRow;
    }

    const { data: sourceRow, error: sourceErr } = await supabaseAdmin
      .from("watcher_sources")
      .select("title, source_url, raw_text, updated_at")
      .eq("kind", PERSONA_SOURCE_KIND)
      .eq("source_url", normalized)
      .maybeSingle();

    if (!sourceErr && sourceRow) {
      const parsed = parsePersonaFromWatcherRow(sourceRow);
      if (parsed) return parsed;
    }
  } catch (err) {
    console.warn("Failed to fetch character persona from Supabase:", err);
  }
  return getCompiledCharacter(normalized);
}

export async function saveCompiledCharacterAsync(
  character: CompiledCharacter,
): Promise<CompiledCharacter[]> {
  const normalizedId = character.character_id.trim().toLowerCase();
  const entry: CompiledCharacter = {
    ...character,
    character_id: normalizedId,
    updated_at: new Date().toISOString(),
  };

  const list = saveCompiledCharacter(entry);

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { error: dedicatedErr } = await (supabaseAdmin as unknown as CharacterPersonasClient)
      .from("character_personas")
      .upsert(
        {
          character_id: normalizedId,
          character_name: entry.character_name,
          raw_personality: entry.raw_personality,
          event_context: entry.event_context,
          compiled_system_prompt: entry.compiled_system_prompt ?? "",
          deployment_status: entry.deployment_status ?? "deployed",
          updated_at: entry.updated_at,
        },
        { onConflict: "character_id" },
      );

    if (!dedicatedErr) {
      return list;
    }

    const { data: existingRow, error: findErr } = await supabaseAdmin
      .from("watcher_sources")
      .select("id")
      .eq("kind", PERSONA_SOURCE_KIND)
      .eq("source_url", normalizedId)
      .maybeSingle();

    if (findErr) {
      console.error("Failed checking existing persona in watcher_sources:", findErr);
      return list;
    }

    const serialized = JSON.stringify(entry);
    if (existingRow?.id) {
      const { error: updateErr } = await supabaseAdmin
        .from("watcher_sources")
        .update({
          title: entry.character_name,
          raw_text: serialized,
          status: "ready",
          updated_at: entry.updated_at,
        })
        .eq("id", existingRow.id);
      if (updateErr) console.error("Failed updating character persona in Supabase:", updateErr);
    } else {
      const { error: insertErr } = await supabaseAdmin.from("watcher_sources").insert({
        title: entry.character_name,
        kind: PERSONA_SOURCE_KIND,
        source_url: normalizedId,
        raw_text: serialized,
        status: "ready",
        chunk_count: 0,
        updated_at: entry.updated_at,
      });
      if (insertErr) console.error("Failed inserting character persona in Supabase:", insertErr);
    }
  } catch (err) {
    console.error("Unexpected error persisting character persona to Supabase:", err);
  }

  return list;
}
