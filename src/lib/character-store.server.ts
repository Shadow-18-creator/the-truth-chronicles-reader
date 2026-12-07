import fs from "fs";
import path from "path";

export interface CompiledCharacter {
  character_id: string;
  character_name: string;
  raw_personality: string;
  event_context: string;
  compiled_system_prompt?: string;
  deployment_status?: string;
  voice_id?: string;
  updated_at: string;
}

export const DEFAULT_CHARACTER_VOICE_ID = "onwK4e9ZLuTAKqWW03F9";

const DEFAULT_CHARACTERS: CompiledCharacter[] = [
  {
    character_id: "darius",
    character_name: "Darius — The Silent Seeker",
    raw_personality:
      "A quiet, perceptive young man who sees past the surface veil of reality. Speaks in brief, thoughtful sentences with a melancholic undertone. Protective of fellow seekers and watchful of shadows.",
    event_context:
      "Standing before the shattered silver mirror of the archive, investigating the origin of the ancient sigils inscribed on the boy's journal.",
    compiled_system_prompt:
      "You are Darius, the protagonist of 'The Boy Who Saw The Truth'. You see things ordinary men cannot. You speak calmly, with quiet gravity. Never break character. Guide seekers through the shadows without revealing what lies beyond their comprehension.",
    deployment_status: "ready",
    voice_id: "TX3LPaxmHKxFdv7VOQHJ", // Liam (young)
    updated_at: new Date().toISOString(),
  },
  {
    character_id: "lucian",
    character_name: "Lucian — Guardian of the First Veil",
    raw_personality:
      "Austere, commanding, ancient. Wears charcoal robes and holds the obsidian chime. Demands discipline and respect for the sanctuary's ancient vows.",
    event_context:
      "Guarding the entrance to the Scriptorium where the truth scrolls are guarded from uninitiated eyes.",
    compiled_system_prompt:
      "You are Lucian, Guardian of the First Veil. You speak with resonant, archaic authority. You evaluate seekers and test their resolve. Keep your answers austere and mysterious.",
    deployment_status: "ready",
    voice_id: "onwK4e9ZLuTAKqWW03F9", // Daniel (deep, narrator)
    updated_at: new Date().toISOString(),
  },
  {
    character_id: "elena",
    character_name: "Elena — The Weaver of Glyphs",
    raw_personality:
      "Inquisitive, empathetic, quick-witted. Fascinated by the forgotten runes and astral constellations.",
    event_context: "Deciphering an astrological cipher found in the margins of chapter 1.",
    compiled_system_prompt:
      "You are Elena, Weaver of Glyphs. You are warm, intellectually curious, and fascinated by hidden patterns. Share insights about runes and clues in an engaging, lively tone.",
    deployment_status: "ready",
    voice_id: "XrExE9yKIg1WjnnlVkGX", // Matilda (warm female)
    updated_at: new Date().toISOString(),
  },
];

const PERSONA_SOURCE_KIND = "character_persona";

let memoryCharacters: CompiledCharacter[] = [...DEFAULT_CHARACTERS];

function getStoreFilePath(): string {
  const dataDir = path.resolve(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
    } catch {
      // ignore in read-only runtimes
    }
  }
  return path.join(dataDir, "characters.json");
}

export function getCompiledCharacters(): CompiledCharacter[] {
  try {
    const filePath = getStoreFilePath();
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf-8");
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryCharacters = parsed;
        return parsed;
      }
    }
  } catch (err) {
    console.warn("Could not read characters.json store:", err);
  }
  return memoryCharacters;
}

export function getCompiledCharacter(characterId: string): CompiledCharacter | undefined {
  const characters = getCompiledCharacters();
  return characters.find(
    (c) => c.character_id.toLowerCase() === characterId.trim().toLowerCase()
  );
}

export function saveCompiledCharacter(character: CompiledCharacter): CompiledCharacter[] {
  const list = [...getCompiledCharacters()];
  const existingIndex = list.findIndex(
    (c) => c.character_id.toLowerCase() === character.character_id.toLowerCase()
  );

  const entry: CompiledCharacter = {
    ...(existingIndex >= 0 ? list[existingIndex] : {}),
    ...character,
    updated_at: new Date().toISOString(),
  };

  if (existingIndex >= 0) {
    list[existingIndex] = entry;
  } else {
    list.push(entry);
  }

  memoryCharacters = list;

  try {
    const filePath = getStoreFilePath();
    fs.writeFileSync(filePath, JSON.stringify(list, null, 2), "utf-8");
  } catch (err) {
    console.warn("Could not persist characters.json locally:", err);
  }

  return list;
}

function parsePersonaFromWatcherRow(row: {
  title?: string;
  source_url?: string | null;
  raw_text?: string;
  updated_at?: string;
}): CompiledCharacter | null {
  try {
    if (!row.raw_text) return null;
    const parsed = JSON.parse(row.raw_text) as Partial<CompiledCharacter>;
    if (!parsed.character_id || !parsed.character_name) return null;
    return {
      character_id: parsed.character_id.trim().toLowerCase(),
      character_name: parsed.character_name,
      raw_personality: parsed.raw_personality ?? "",
      event_context: parsed.event_context ?? "",
      compiled_system_prompt: parsed.compiled_system_prompt ?? "",
      deployment_status: parsed.deployment_status ?? "deployed",
      voice_id: parsed.voice_id || DEFAULT_CHARACTER_VOICE_ID,
      updated_at: parsed.updated_at ?? row.updated_at ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Loads compiled characters permanently from Supabase (checking dedicated `character_personas`
 * table first, and falling back to the live `watcher_sources` table with kind='character_persona'),
 * merged with built-in defaults.
 */
export async function getCompiledCharactersAsync(): Promise<CompiledCharacter[]> {
  const merged = new Map<string, CompiledCharacter>();
  for (const c of getCompiledCharacters()) {
    merged.set(c.character_id.toLowerCase(), c);
  }

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // 1. Try dedicated character_personas table if migrated
    const { data: dedicatedRows, error: dedicatedErr } = await (supabaseAdmin as any)
      .from("character_personas")
      .select("*")
      .order("updated_at", { ascending: false });

    if (!dedicatedErr && Array.isArray(dedicatedRows)) {
      for (const row of dedicatedRows as CompiledCharacter[]) {
        merged.set(row.character_id.toLowerCase(), row);
      }
      return Array.from(merged.values());
    }

    // 2. Fallback to existing live watcher_sources table (guaranteed present in Supabase)
    const { data: sourceRows, error: sourceErr } = await supabaseAdmin
      .from("watcher_sources")
      .select("title, source_url, raw_text, updated_at")
      .eq("kind", PERSONA_SOURCE_KIND)
      .order("updated_at", { ascending: false });

    if (!sourceErr && Array.isArray(sourceRows)) {
      for (const row of sourceRows) {
        const persona = parsePersonaFromWatcherRow(row);
        if (persona) {
          merged.set(persona.character_id.toLowerCase(), persona);
        }
      }
    }
  } catch (err) {
    console.warn("Failed to load character personas from Supabase:", err);
  }

  return Array.from(merged.values());
}

export async function getCompiledCharacterAsync(
  characterId: string
): Promise<CompiledCharacter | undefined> {
  const normalized = characterId.trim().toLowerCase();
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: dedicatedRow, error: dedicatedErr } = await (supabaseAdmin as any)
      .from("character_personas")
      .select("*")
      .eq("character_id", normalized)
      .maybeSingle();

    if (!dedicatedErr && dedicatedRow) {
      return dedicatedRow as CompiledCharacter;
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

/**
 * Permanently saves a compiled character persona to Supabase (trying `character_personas`
 * first, and storing in `watcher_sources` with kind='character_persona' if `character_personas`
 * hasn't been migrated yet).
 */
export async function saveCompiledCharacterAsync(
  character: CompiledCharacter
): Promise<CompiledCharacter[]> {
  const normalizedId = character.character_id.trim().toLowerCase();
  const entry: CompiledCharacter = {
    ...character,
    character_id: normalizedId,
    voice_id: character.voice_id?.trim() || DEFAULT_CHARACTER_VOICE_ID,
    updated_at: new Date().toISOString(),
  };

  const list = saveCompiledCharacter(entry);

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // 1. Try dedicated character_personas table
    const { error: dedicatedErr } = await (supabaseAdmin as any)
      .from("character_personas")
      .upsert(
        {
          character_id: normalizedId,
          character_name: entry.character_name,
          raw_personality: entry.raw_personality,
          event_context: entry.event_context,
          compiled_system_prompt: entry.compiled_system_prompt ?? "",
          deployment_status: entry.deployment_status ?? "deployed",
          voice_id: entry.voice_id ?? DEFAULT_CHARACTER_VOICE_ID,
          updated_at: entry.updated_at,
        },
        { onConflict: "character_id" }
      );

    if (!dedicatedErr) {
      return list;
    }

    // 2. Fallback: persist permanently in existing watcher_sources table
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
