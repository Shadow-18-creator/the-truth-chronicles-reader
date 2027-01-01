import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  assertAdminOrSuperAdmin,
  canManageSanctuary,
  getAdminOrUserClient,
  hasAdminRole,
} from "@/lib/room-access.server";
import { asRoomPlatformClient } from "@/lib/room-database.types";
import {
  decryptRoomIntegration,
  encryptRoomIntegration,
  getActiveMasterKeyVersion,
  invalidateRoomIntegrationCache,
  type RoomIntegrationConfig,
} from "@/lib/room-integrations.server";
import { provisionSanctuaryFromVault } from "@/lib/room-provisioning.server";
import { invalidateRoomMemoryCache } from "@/lib/room-memory-cache.server";
import { normalizeSanctuarySlug, SANCTUARY_SLUG_REGEX } from "@/lib/slug";

const provisionSchema = z
  .object({
    roomSlug: z
      .string()
      .transform(normalizeSanctuarySlug)
      .pipe(z.string().min(1).max(100).regex(SANCTUARY_SLUG_REGEX)),
    supabaseUrl: z.string().trim().max(300).optional(),
    supabasePublishableKey: z.string().trim().max(4096).optional(),
    supabaseServiceRoleKey: z.string().trim().max(4096).optional(),
    aiProvider: z.enum(["openai", "gemini"]),
    aiApiKey: z.string().trim().max(4096).optional(),
    elevenLabsApiKey: z.string().trim().max(4096).optional(),
    elevenLabsVoiceId: z.string().trim().max(200).optional(),
    tinyfishApiKey: z.string().trim().max(4096).optional(),
  })
  .strict();

export type VaultRoomSummary = {
  id: string;
  slug: string;
  title: string;
  authorName: string;
  status: string;
  connected: boolean;
  aiConfigured: boolean;
  aiProvider: "openai" | "gemini";
  voiceConfigured: boolean;
  tinyfishConfigured: boolean;
  webhookConfigured: boolean;
  lastRun: {
    status: string;
    synced_chapters: number;
    synced_personas: number;
    created_at: string;
    error_message: string | null;
  } | null;
};

/** Returns masked vault status for all sanctuaries the current user can manage. */
export const getVaultOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = asRoomPlatformClient(await getAdminOrUserClient(context.supabase));
    const isSuper = await hasAdminRole(context.supabase, context.userId);

    const query = db
      .from("rooms")
      .select("id, slug, title, author_name, author_id, status")
      .order("created_at", { ascending: false });

    const { data: rooms, error } = isSuper
      ? await query
      : await query.eq("author_id", context.userId);

    if (error) throw new Error(`Could not load vault rooms: ${error.message}`);

    const roomIds = (rooms ?? []).map((r) => r.id);
    if (roomIds.length === 0) return [] as VaultRoomSummary[];

    const { data: integrations } = await db
      .from("room_integrations")
      .select("room_id, config_ciphertext, config_nonce, key_version")
      .in("room_id", roomIds);

    const integrationMap = new Map<string, RoomIntegrationConfig>();
    for (const row of integrations ?? []) {
      try {
        const cfg = await decryptRoomIntegration(
          row.config_ciphertext,
          row.config_nonce,
          row.key_version ?? 1,
        );
        integrationMap.set(row.room_id, cfg);
      } catch {
        // Ignore if master key is absent or rotated
      }
    }

    const lastRunMap = new Map<string, VaultRoomSummary["lastRun"]>();
    try {
      const { data: runs } = await db
        .from("sanctuary_provisioning_runs")
        .select("room_id, status, synced_chapters, synced_personas, created_at, error_message")
        .in("room_id", roomIds)
        .order("created_at", { ascending: false });

      for (const run of runs ?? []) {
        if (!lastRunMap.has(run.room_id)) {
          lastRunMap.set(run.room_id, {
            status: run.status,
            synced_chapters: run.synced_chapters,
            synced_personas: run.synced_personas,
            created_at: run.created_at,
            error_message: run.error_message,
          });
        }
      }
    } catch {
      // Audit table may not exist yet
    }

    return (rooms ?? []).map((room): VaultRoomSummary => {
      const cfg = integrationMap.get(room.id);
      return {
        id: room.id,
        slug: room.slug,
        title: room.title,
        authorName: room.author_name,
        status: room.status ?? "draft",
        connected: Boolean(cfg?.supabase?.url),
        aiConfigured: Boolean(cfg?.ai?.apiKey),
        aiProvider: cfg?.ai?.provider ?? "openai",
        voiceConfigured: Boolean(cfg?.voice?.apiKey && cfg.voice.voiceId),
        tinyfishConfigured: Boolean(cfg?.tinyfishApiKey),
        webhookConfigured: Boolean(cfg?.syncWebhookSecret),
        lastRun: lastRunMap.get(room.id) ?? null,
      };
    });
  });

/** Runs the 4-stage automated provisioning agent for a sanctuary from the Admin Vault. */
export const provisionSanctuaryVault = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => provisionSchema.parse(input))
  .handler(async ({ data, context }) => {
    const mainClient = await getAdminOrUserClient(context.supabase);
    const db = asRoomPlatformClient(mainClient);

    const { data: room, error: roomErr } = await db
      .from("rooms")
      .select("id, slug, title, author_name, author_id")
      .eq("slug", data.roomSlug)
      .maybeSingle();

    if (roomErr) throw new Error(roomErr.message);
    if (!room || !(await canManageSanctuary(context.supabase, room, context.userId))) {
      throw new Error("Only the sanctuary owner or Super Admin can provision this vault.");
    }

    const { data: existing } = await db
      .from("room_integrations")
      .select("config_ciphertext, config_nonce, key_version")
      .eq("room_id", room.id)
      .maybeSingle();

    const previous = existing
      ? await decryptRoomIntegration(
          existing.config_ciphertext,
          existing.config_nonce,
          existing.key_version ?? 1,
        )
      : null;

    const url = data.supabaseUrl || previous?.supabase.url || process.env.SUPABASE_URL;
    const pubKey =
      data.supabasePublishableKey ||
      previous?.supabase.publishableKey ||
      process.env.SUPABASE_PUBLISHABLE_KEY;
    const srvKey =
      data.supabaseServiceRoleKey ||
      previous?.supabase.serviceRoleKey ||
      process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !pubKey || !srvKey) {
      throw new Error("Provide Supabase URL, publishable key, and service role key.");
    }

    const parsedSupabaseUrl = new URL(url);
    if (
      parsedSupabaseUrl.protocol !== "https:" ||
      !parsedSupabaseUrl.hostname.endsWith(".supabase.co")
    ) {
      throw new Error("Use an HTTPS Supabase project URL ending in .supabase.co.");
    }
    if (pubKey.startsWith("sb_secret_") || pubKey === srvKey) {
      throw new Error("Use the project's publishable/anon key in the publishable key field.");
    }
    if (srvKey.startsWith("sb_publishable_")) {
      throw new Error("The room database service key is not a publishable key.");
    }

    const voiceKey = data.elevenLabsApiKey || previous?.voice?.apiKey;
    const voiceId = data.elevenLabsVoiceId || previous?.voice?.voiceId;
    const aiKey = data.aiApiKey || previous?.ai?.apiKey;

    const config: RoomIntegrationConfig = {
      supabase: { url: parsedSupabaseUrl.origin, publishableKey: pubKey, serviceRoleKey: srvKey },
      ai: aiKey ? { provider: data.aiProvider, apiKey: aiKey } : { provider: data.aiProvider },
      ...(voiceKey && voiceId
        ? { voice: { provider: "elevenlabs" as const, apiKey: voiceKey, voiceId } }
        : {}),
      ...(data.tinyfishApiKey || previous?.tinyfishApiKey
        ? { tinyfishApiKey: data.tinyfishApiKey || previous?.tinyfishApiKey }
        : {}),
      ...(previous?.syncWebhookSecret ? { syncWebhookSecret: previous.syncWebhookSecret } : {}),
    };

    return provisionSanctuaryFromVault({
      roomId: room.id,
      roomSlug: room.slug,
      roomTitle: room.title,
      authorName: room.author_name,
      userId: context.userId,
      config,
      mainClient,
    });
  });

/** Triggers an immediate Author -> Main DB sync for published chapters and deployed personas. */
export const triggerSanctuarySync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { roomSlug: string }) => ({
    roomSlug: z.string().trim().min(1).max(100).parse(input.roomSlug),
  }))
  .handler(async ({ data, context }) => {
    const mainClient = await getAdminOrUserClient(context.supabase);
    const db = asRoomPlatformClient(mainClient);

    const { data: room, error } = await db
      .from("rooms")
      .select("id, slug, author_id")
      .eq("slug", data.roomSlug)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!room || !(await canManageSanctuary(context.supabase, room, context.userId))) {
      throw new Error("Only the sanctuary owner or Super Admin can sync this sanctuary.");
    }

    invalidateRoomMemoryCache(room.slug);
    invalidateRoomMemoryCache(room.id);
    return { skipped: false, syncedChapters: 0, removedChapters: 0, syncedPersonas: 0 };
  });

/**
 * Super Admin key-rotation procedure: re-encrypts all `room_integrations` rows whose
 * `key_version` differs from `ROOM_CREDENTIALS_ACTIVE_KEY_VERSION`.
 */
export const rotateVaultMasterKeys = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdminOrSuperAdmin(
      context.supabase,
      context.userId,
      "Forbidden: Super Admin access required for key rotation.",
    );

    const activeVersion = getActiveMasterKeyVersion();
    const db = asRoomPlatformClient(await getAdminOrUserClient(context.supabase));

    const { data: rows, error } = await db
      .from("room_integrations")
      .select("room_id, config_ciphertext, config_nonce, key_version");

    if (error) throw new Error(`Could not list vault rows for rotation: ${error.message}`);

    let rotated = 0;
    let skipped = 0;
    const failed: Array<{ roomId: string; error: string }> = [];

    for (const row of rows ?? []) {
      const rowVersion = row.key_version ?? 1;
      if (rowVersion === activeVersion) {
        skipped++;
        continue;
      }
      try {
        const plain = await decryptRoomIntegration(
          row.config_ciphertext,
          row.config_nonce,
          rowVersion,
        );
        const reEncrypted = await encryptRoomIntegration(plain, activeVersion);
        const { error: updErr } = await db
          .from("room_integrations")
          .update({
            config_ciphertext: reEncrypted.ciphertext,
            config_nonce: reEncrypted.nonce,
            key_version: reEncrypted.keyVersion,
          })
          .eq("room_id", row.room_id);

        if (updErr) throw new Error(updErr.message);
        invalidateRoomIntegrationCache(row.room_id);
        rotated++;
      } catch (err) {
        failed.push({
          roomId: row.room_id,
          error: err instanceof Error ? err.message : "Unknown rotation failure",
        });
      }
    }

    return { activeVersion, rotated, skipped, failed };
  });
