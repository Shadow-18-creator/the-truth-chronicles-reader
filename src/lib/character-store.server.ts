import fs from "fs";
import path from "path";

export interface CompiledCharacter {
  character_id: string;
  character_name: string;
  raw_personality: string;
  event_context: string;
  compiled_system_prompt?: string;
  deployment_status?: string;
  updated_at: string;
}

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
    updated_at: new Date().toISOString(),
  },
];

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

/**
 * Lovable Cloud (Supabase) aware list lookup with local/default fallback.
 */
export async function getCompiledCharactersAsync(): Promise<CompiledCharacter[]> {
  const localList = getCompiledCharacters();
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as any)
      .from("character_personas")
      .select("*")
      .order("updated_at", { ascending: false });

    if (!error && Array.isArray(data) && data.length > 0) {
      const merged = new Map<string, CompiledCharacter>();
      for (const c of localList) merged.set(c.character_id.toLowerCase(), c);
      for (const row of data as CompiledCharacter[]) {
        merged.set(row.character_id.toLowerCase(), row);
      }
      return Array.from(merged.values());
    }
  } catch {
    // Fall back to local/memory store if Supabase table not migrated yet
  }
  return localList;
}

export async function getCompiledCharacterAsync(
  characterId: string
): Promise<CompiledCharacter | undefined> {
  const normalized = characterId.trim().toLowerCase();
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as any)
      .from("character_personas")
      .select("*")
      .eq("character_id", normalized)
      .maybeSingle();

    if (!error && data) {
      return data as CompiledCharacter;
    }
  } catch {
    // Fall back to local/memory store
  }
  return getCompiledCharacter(normalized);
}

export async function saveCompiledCharacterAsync(
  character: CompiledCharacter
): Promise<CompiledCharacter[]> {
  const list = saveCompiledCharacter(character);
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await (supabaseAdmin as any).from("character_personas").upsert(
      {
        character_id: character.character_id.trim().toLowerCase(),
        character_name: character.character_name,
        raw_personality: character.raw_personality,
        event_context: character.event_context,
        compiled_system_prompt: character.compiled_system_prompt ?? "",
        deployment_status: character.deployment_status ?? "deployed",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "character_id" }
    );
  } catch {
    // Local/memory store already updated
  }
  return list;
}
