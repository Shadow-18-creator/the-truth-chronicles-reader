import fs from "node:fs";
import path from "node:path";
import { isSanctuaryPublished } from "./character-chat-security";

export interface CompiledCharacter {
  character_id: string;
  character_name: string;
  raw_personality: string;
  event_context: string;
  compiled_system_prompt: string;
  deployment_status: string;
  updated_at: string;
  room_slug?: string;
  room_id?: string | null;
  avatar_url?: string | null;
}

/** Public-safe projection exposed to unauthenticated readers (no private notes or system prompt). */
export interface PublicCharacter {
  character_id: string;
  character_name: string;
  event_context: string;
  updated_at: string;
  room_slug?: string;
  room_id?: string | null;
  avatar_url?: string | null;
}

/** Strips private author notes and compiled system prompts from a character persona record. */
export function toPublicCharacter(character: CompiledCharacter): PublicCharacter {
  return {
    character_id: character.character_id,
    character_name: character.character_name,
    event_context: character.event_context,
    updated_at: character.updated_at,
    ...(character.room_slug ? { room_slug: character.room_slug } : {}),
    ...(character.room_id !== undefined ? { room_id: character.room_id } : {}),
    ...(character.avatar_url ? { avatar_url: character.avatar_url } : {}),
  };
}

/** Fails closed for sanctuary-specific reads when a persona has no matching owner scope. */
export function isCharacterAssignedToSanctuary(
  character: Pick<CompiledCharacter, "room_id" | "room_slug">,
  roomSlug?: string,
  roomId?: string | null,
): boolean {
  if (!roomSlug) return true;
  if (roomId && character.room_id) return character.room_id === roomId;
  return character.room_slug === roomSlug;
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
    insert: (
      row: Omit<CompiledCharacter, "room_slug">,
    ) => Promise<{ error: { message: string; code?: string } | null }>;
    update: (row: Omit<CompiledCharacter, "room_slug">) => {
      eq: (
        col: string,
        val: string,
      ) => {
        eq: (
          col2: string,
          val2: string,
        ) => {
          select: (cols: string) => {
            maybeSingle: () => Promise<{
              data: { character_id: string } | null;
              error: { message: string; code?: string } | null;
            }>;
          };
        };
      };
    };
    upsert: (
      row: Omit<CompiledCharacter, "room_slug">,
      opts: { onConflict: string },
    ) => Promise<{ error: { message: string; code?: string } | null }>;
  };
};

function mergeIfNewer(
  merged: Map<string, CompiledCharacter>,
  candidate: CompiledCharacter | null | undefined,
): void {
  if (!candidate?.character_id) return;
  const key = candidate.character_id.toLowerCase();
  const existing = merged.get(key);
  if (!existing) {
    merged.set(key, { ...candidate, character_id: key });
    return;
  }
  const existingTime = Date.parse(existing.updated_at || "") || 0;
  const candidateTime = Date.parse(candidate.updated_at || "") || 0;
  if (candidateTime >= existingTime) {
    merged.set(key, { ...candidate, character_id: key });
  }
}

async function resolveRoomIdBySlug(roomSlug?: string): Promise<string | null> {
  if (!roomSlug) return null;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { asRoomPlatformClient } = await import("@/lib/room-database.types");
    const { data } = await asRoomPlatformClient(supabaseAdmin)
      .from("rooms")
      .select("id")
      .eq("slug", roomSlug)
      .maybeSingle();
    return data?.id ?? null;
  } catch {
    return null;
  }
}

export async function listCompiledCharactersAsync(roomSlug?: string): Promise<CompiledCharacter[]> {
  const merged = new Map<string, CompiledCharacter>();
  for (const item of readLocalStore()) {
    merged.set(item.character_id.toLowerCase(), item);
  }

  let resolvedRoomId: string | null = null;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    resolvedRoomId = await resolveRoomIdBySlug(roomSlug);

    const { data: sourceRows, error: sourceErr } = await supabaseAdmin
      .from("watcher_sources")
      .select("title, source_url, raw_text, updated_at")
      .eq("kind", PERSONA_SOURCE_KIND)
      .order("updated_at", { ascending: false });

    if (!sourceErr && Array.isArray(sourceRows)) {
      for (const row of sourceRows) {
        mergeIfNewer(merged, parsePersonaFromWatcherRow(row));
      }
    }

    const { data: dedicatedRows, error: dedicatedErr } = await (
      supabaseAdmin as unknown as CharacterPersonasClient
    )
      .from("character_personas")
      .select("*")
      .order("updated_at", { ascending: false });

    if (!dedicatedErr && Array.isArray(dedicatedRows)) {
      for (const row of dedicatedRows) {
        mergeIfNewer(merged, row);
      }
    }

    if (roomSlug && resolvedRoomId) {
      const { getRoomDatabase } = await import("@/lib/room-integrations.server");
      const roomDb = await getRoomDatabase(resolvedRoomId, roomSlug);
      if (!roomDb.usesPlatformDatabase) {
        const { data: authorRows, error: authorErr } = await (
          roomDb.client as unknown as CharacterPersonasClient
        )
          .from("character_personas")
          .select("*")
          .order("updated_at", { ascending: false });
        if (!authorErr && Array.isArray(authorRows)) {
          for (const row of authorRows) {
            mergeIfNewer(merged, { ...row, room_id: resolvedRoomId, room_slug: roomSlug });
          }
        }
      }
    }
  } catch (err) {
    console.warn("Failed to list character personas from Supabase:", err);
  }

  const all = Array.from(merged.values());
  if (!roomSlug) return all;
  return all.filter((character) =>
    isCharacterAssignedToSanctuary(character, roomSlug, resolvedRoomId),
  );
}

/**
 * Returns only deployed characters projected to public-safe fields, so private
 * `raw_personality` notes and `compiled_system_prompt` instructions are never exposed.
 */
export async function listPublicCharactersAsync(roomSlug?: string): Promise<PublicCharacter[]> {
  const { fetchRoomBySlug, PRIMARY_ROOM_SLUG } = await import("@/lib/rooms");
  const publicRoomSlug = roomSlug ?? PRIMARY_ROOM_SLUG;
  try {
    if (!isSanctuaryPublished(await fetchRoomBySlug(publicRoomSlug))) return [];
  } catch {
    return [];
  }

  const all = await listCompiledCharactersAsync(publicRoomSlug);
  return all
    .filter((c) => (c.deployment_status ?? "").toLowerCase() === "deployed")
    .map(toPublicCharacter);
}

export async function getCompiledCharacterAsync(
  characterId: string,
  roomSlug?: string,
): Promise<CompiledCharacter | undefined> {
  const normalized = characterId.trim().toLowerCase();
  const resolvedRoomId = roomSlug ? await resolveRoomIdBySlug(roomSlug) : null;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: dedicatedRow, error: dedicatedErr } = await (
      supabaseAdmin as unknown as CharacterPersonasClient
    )
      .from("character_personas")
      .select("*")
      .eq("character_id", normalized)
      .maybeSingle();

    if (
      !dedicatedErr &&
      dedicatedRow &&
      isCharacterAssignedToSanctuary(dedicatedRow, roomSlug, resolvedRoomId)
    ) {
      return dedicatedRow;
    }

    if (roomSlug) {
      if (resolvedRoomId) {
        const { getRoomDatabase } = await import("@/lib/room-integrations.server");
        const roomDb = await getRoomDatabase(resolvedRoomId, roomSlug);
        if (!roomDb.usesPlatformDatabase) {
          const { data: authorRow, error: authorErr } = await (
            roomDb.client as unknown as CharacterPersonasClient
          )
            .from("character_personas")
            .select("*")
            .eq("character_id", normalized)
            .maybeSingle();
          if (!authorErr && authorRow) {
            return { ...authorRow, room_id: resolvedRoomId, room_slug: roomSlug };
          }
        }
      }
    }

    const { data: sourceRow, error: sourceErr } = await supabaseAdmin
      .from("watcher_sources")
      .select("title, source_url, raw_text, updated_at")
      .eq("kind", PERSONA_SOURCE_KIND)
      .eq("source_url", normalized)
      .maybeSingle();

    if (!sourceErr && sourceRow) {
      const parsed = parsePersonaFromWatcherRow(sourceRow);
      if (parsed && isCharacterAssignedToSanctuary(parsed, roomSlug, resolvedRoomId)) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn("Failed to fetch character persona from Supabase:", err);
  }
  const local = getCompiledCharacter(normalized);
  return local && isCharacterAssignedToSanctuary(local, roomSlug, resolvedRoomId)
    ? local
    : undefined;
}

async function upsertPersonaRow(
  client: CharacterPersonasClient,
  row: Omit<CompiledCharacter, "room_slug">,
): Promise<{ error: { message: string; code?: string } | null }> {
  const firstAttempt = await client
    .from("character_personas")
    .upsert(row, { onConflict: "character_id" });
  if (!firstAttempt.error) return firstAttempt;

  // Fallback for schemas that do not yet have the optional room_id column
  if ("room_id" in row && firstAttempt.error.message.includes("room_id")) {
    const { room_id: _omitted, ...withoutRoomId } = row;
    return client.from("character_personas").upsert(withoutRoomId, { onConflict: "character_id" });
  }
  return firstAttempt;
}

export async function saveCompiledCharacterAsync(
  character: CompiledCharacter,
  options: { allowCrossSanctuary?: boolean } = {},
): Promise<CompiledCharacter[]> {
  const normalizedId = character.character_id.trim().toLowerCase();
  const updatedAt = new Date().toISOString();
  const resolvedRoomId =
    character.room_id ?? (await resolveRoomIdBySlug(character.room_slug)) ?? null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: existingSource, error: existingSourceError } = await supabaseAdmin
    .from("watcher_sources")
    .select("id, title, source_url, raw_text, updated_at")
    .eq("kind", PERSONA_SOURCE_KIND)
    .eq("source_url", normalizedId)
    .maybeSingle();

  const personaClient = supabaseAdmin as unknown as CharacterPersonasClient;
  const { data: existingDedicated, error: existingDedicatedError } = await personaClient
    .from("character_personas")
    .select("*")
    .eq("character_id", normalizedId)
    .maybeSingle();

  if (!options.allowCrossSanctuary) {
    if (existingSourceError || existingDedicatedError) {
      throw new Error("Could not verify this character's sanctuary ownership.");
    }
    if (existingSource) {
      const sourcePersona = parsePersonaFromWatcherRow(existingSource);
      if (
        !sourcePersona ||
        !isCharacterAssignedToSanctuary(sourcePersona, character.room_slug, resolvedRoomId)
      ) {
        throw new Error("This character belongs to another sanctuary.");
      }
    }
    const localPersona = getCompiledCharacter(normalizedId);
    if (
      localPersona &&
      !isCharacterAssignedToSanctuary(localPersona, character.room_slug, resolvedRoomId)
    ) {
      throw new Error("This character belongs to another sanctuary.");
    }
    if (
      existingDedicated &&
      !isCharacterAssignedToSanctuary(existingDedicated, character.room_slug, resolvedRoomId)
    ) {
      throw new Error("This character belongs to another sanctuary.");
    }
  }

  const entry: CompiledCharacter = {
    ...character,
    character_id: normalizedId,
    room_id: resolvedRoomId,
    updated_at: updatedAt,
  };

  const baseRow: Omit<CompiledCharacter, "room_slug"> = {
    character_id: normalizedId,
    character_name: entry.character_name,
    raw_personality: entry.raw_personality,
    event_context: entry.event_context,
    compiled_system_prompt: entry.compiled_system_prompt ?? "",
    deployment_status: entry.deployment_status ?? "deployed",
    updated_at: updatedAt,
    ...(resolvedRoomId ? { room_id: resolvedRoomId } : {}),
  };

  // If this sanctuary uses an external Author Supabase DB, persist there as well
  if (character.room_slug && resolvedRoomId) {
    try {
      const { getRoomDatabase } = await import("@/lib/room-integrations.server");
      const roomDb = await getRoomDatabase(resolvedRoomId, character.room_slug);
      if (!roomDb.usesPlatformDatabase) {
        const { error: authorErr } = await upsertPersonaRow(
          roomDb.client as unknown as CharacterPersonasClient,
          baseRow,
        );
        if (authorErr) {
          throw new Error(`Author Supabase character_personas upsert failed: ${authorErr.message}`);
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("Author Supabase")) {
        throw err;
      }
    }
  }

  let dedicatedErr: { message: string; code?: string } | null = null;
  if (options.allowCrossSanctuary) {
    const result = await upsertPersonaRow(personaClient, baseRow);
    dedicatedErr = result.error;
  } else if (existingDedicated) {
    if (!resolvedRoomId) {
      dedicatedErr = { message: "Sanctuary identity could not be verified." };
    } else {
      const { data: updatedPersona, error } = await personaClient
        .from("character_personas")
        .update(baseRow)
        .eq("character_id", normalizedId)
        .eq("room_id", resolvedRoomId)
        .select("character_id")
        .maybeSingle();
      dedicatedErr = error ?? (updatedPersona ? null : { message: "Character ownership changed." });
    }
    if (dedicatedErr) {
      throw new Error("This character could not be updated without changing sanctuary ownership.");
    }
  } else {
    const { error } = await personaClient.from("character_personas").insert(baseRow);
    dedicatedErr = error;
  }

  // Sync or fall back to watcher_sources
  const serialized = JSON.stringify(entry);
  let watcherFallbackErr: string | null = null;

  if (!options.allowCrossSanctuary && dedicatedErr?.code === "23505") {
    throw new Error("This character ID is already in use. Reload and try again.");
  }

  if (existingSource?.id) {
    const { data: updatedSource, error: updateErr } = await supabaseAdmin
      .from("watcher_sources")
      .update({
        title: entry.character_name,
        raw_text: serialized,
        status: "ready",
        updated_at: updatedAt,
      })
      .eq("id", existingSource.id)
      .eq("raw_text", existingSource.raw_text)
      .select("id")
      .maybeSingle();
    if (updateErr) watcherFallbackErr = updateErr.message;
    else if (!updatedSource) watcherFallbackErr = "Character source changed; reload and retry.";
  } else if (dedicatedErr && !existingSourceError) {
    const { error: insertErr } = await supabaseAdmin.from("watcher_sources").insert({
      title: entry.character_name,
      kind: PERSONA_SOURCE_KIND,
      source_url: normalizedId,
      raw_text: serialized,
      status: "ready",
      chunk_count: 0,
      updated_at: updatedAt,
    });
    if (insertErr) watcherFallbackErr = insertErr.message;
  } else if (existingSourceError) {
    watcherFallbackErr = existingSourceError.message;
  }

  if (dedicatedErr && watcherFallbackErr) {
    throw new Error(
      `Failed to persist character persona to Supabase (character_personas: ${dedicatedErr.message}; watcher_sources: ${watcherFallbackErr})`,
    );
  }

  return saveCompiledCharacter(entry);
}
