import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { asRoomPlatformClient } from "@/lib/room-database.types";
import { getRoomDatabase } from "@/lib/room-integrations.server";

export type SyncResult = {
  skipped: boolean;
  syncedChapters: number;
  removedChapters: number;
  syncedPersonas: number;
};

const encoder = new TextEncoder();

/** Generates a random hex webhook secret for Author -> Platform sync verification. */
export function generateWebhookSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Computes an HMAC-SHA256 hex signature for a webhook payload. */
export async function computeHmacSignature(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time verification of an HMAC-SHA256 hex signature. */
export async function verifySyncWebhookSignature(
  payload: string,
  providedSignature: string | null,
  secret: string,
): Promise<boolean> {
  if (!providedSignature || !secret) return false;
  const normalized = providedSignature
    .replace(/^sha256=/i, "")
    .trim()
    .toLowerCase();
  const expected = await computeHmacSignature(payload, secret);
  if (normalized.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ normalized.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Filters author chapters to published-only rows and maps them to Main DB upsert records.
 */
export function mapPublishedChaptersForSync<
  T extends {
    id: string;
    number: number;
    slug: string;
    title: string;
    summary: string | null;
    content: string;
    published_at: string | null;
    updated_at?: string;
  },
>(rows: T[], roomId: string) {
  return rows
    .filter((ch) => Boolean(ch.published_at))
    .map((ch) => ({
      room_id: roomId,
      source_chapter_id: ch.id,
      number: ch.number,
      slug: `${roomId.slice(0, 8)}-${ch.slug}`,
      title: ch.title,
      summary: ch.summary,
      content: ch.content,
      published_at: ch.published_at,
      updated_at: ch.updated_at ?? new Date().toISOString(),
    }));
}

/**
 * Efficiently batch-syncs published chapters and deployed character personas
 * from an Author's dedicated Supabase into the Super Admin's Main DB.
 */
export async function syncSanctuaryToPlatform(
  roomId: string,
  roomSlug: string,
  fallbackClient?: SupabaseClient<Database>,
): Promise<SyncResult> {
  const { client: authorClient, usesPlatformDatabase } = await getRoomDatabase(roomId, roomSlug);
  if (usesPlatformDatabase) {
    return { skipped: true, syncedChapters: 0, removedChapters: 0, syncedPersonas: 0 };
  }

  let mainDbRaw: SupabaseClient<Database>;
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    mainDbRaw = supabaseAdmin;
  } else if (fallbackClient) {
    mainDbRaw = fallbackClient;
  } else {
    throw new Error("Main platform Supabase credentials are required for sync.");
  }

  const mainDb = asRoomPlatformClient(mainDbRaw);

  // 1. Batch-read published chapters from Author DB (drafts stay strictly in Author DB)
  const { data: authorChapters, error: chErr } = await authorClient
    .from("chapters")
    .select("id, number, slug, title, summary, content, published_at, updated_at")
    .not("published_at", "is", null)
    .order("number", { ascending: true });

  if (chErr) throw new Error(`Author chapter sync read failed: ${chErr.message}`);

  const mappedChapters = mapPublishedChaptersForSync(authorChapters ?? [], roomId);
  const publishedSourceIds = new Set(mappedChapters.map((c) => c.source_chapter_id));

  if (mappedChapters.length > 0) {
    const { error: upsertErr } = await mainDb
      .from("chapters")
      .upsert(mappedChapters, { onConflict: "room_id,source_chapter_id" });
    if (upsertErr) throw new Error(`Main DB chapter sync failed: ${upsertErr.message}`);
  }

  // Remove chapters previously synced from this room that are now unpublished/deleted
  const { data: existingSynced } = await mainDb
    .from("chapters")
    .select("id, source_chapter_id")
    .eq("room_id", roomId)
    .not("source_chapter_id", "is", null);

  const staleIds = (existingSynced ?? [])
    .filter((row) => row.source_chapter_id && !publishedSourceIds.has(row.source_chapter_id))
    .map((row) => row.id);

  if (staleIds.length > 0) {
    await mainDb.from("chapters").delete().in("id", staleIds);
  }

  // 2. Batch-sync deployed character personas (if table exists in Author DB)
  let syncedPersonas = 0;
  try {
    type PersonaRow = {
      character_id: string;
      character_name: string;
      raw_personality: string;
      event_context: string;
      compiled_system_prompt: string;
      deployment_status: string;
      updated_at: string;
    };
    const { data: personas, error: pErr } = await (
      authorClient as unknown as {
        from: (t: "character_personas") => {
          select: (c: string) => {
            eq: (
              col: string,
              val: string,
            ) => Promise<{ data: PersonaRow[] | null; error: unknown }>;
          };
        };
      }
    )
      .from("character_personas")
      .select(
        "character_id, character_name, raw_personality, event_context, compiled_system_prompt, deployment_status, updated_at",
      )
      .eq("deployment_status", "deployed");

    if (!pErr && personas && personas.length > 0) {
      const payload = personas.map((p) => ({ ...p, room_id: roomId }));
      await (
        mainDbRaw as unknown as {
          from: (t: "character_personas") => {
            upsert: (rows: unknown[], opts: { onConflict: string }) => Promise<unknown>;
          };
        }
      )
        .from("character_personas")
        .upsert(payload, { onConflict: "character_id" });
      syncedPersonas = payload.length;
    }
  } catch {
    // Author DB may not have character_personas table yet
  }

  return {
    skipped: false,
    syncedChapters: mappedChapters.length,
    removedChapters: staleIds.length,
    syncedPersonas,
  };
}
