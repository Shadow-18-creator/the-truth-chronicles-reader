import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { asRoomPlatformClient } from "@/lib/room-database.types";
import {
  createRoomSupabaseClient,
  encryptRoomIntegration,
  invalidateRoomIntegrationCache,
  type RoomIntegrationConfig,
} from "@/lib/room-integrations.server";
import { generateWebhookSecret } from "@/lib/room-sync.server";
import { migratePlatformDataToAuthorDb } from "@/lib/room-migration.server";
import { invalidateRoomMemoryCache } from "@/lib/room-memory-cache.server";

export type ProvisioningStep = {
  key: "validate" | "vault" | "bootstrap" | "sync_activate";
  label: string;
  status: "done" | "skipped" | "failed";
  detail: string;
};

export type ProvisioningResult = {
  ok: boolean;
  steps: ProvisioningStep[];
  syncedChapters: number;
  syncedPersonas: number;
  webhookSecretGenerated: boolean;
};

/**
 * Deterministic 4-stage provisioning agent:
 * 1. Validate & probe Author Supabase + AI/voice keys
 * 2. Encrypt & store config in `room_integrations`
 * 3. Bootstrap Author dataset (`watcher_config`) & Main DB `author-<slug>` chat room
 * 4. Run initial Author -> Main DB sync and publish the sanctuary
 */
export async function provisionSanctuaryFromVault(params: {
  roomId: string;
  roomSlug: string;
  roomTitle: string;
  authorName: string;
  userId: string;
  config: RoomIntegrationConfig;
  mainClient: SupabaseClient<Database>;
}): Promise<ProvisioningResult> {
  const steps: ProvisioningStep[] = [];
  const mainDb = asRoomPlatformClient(params.mainClient);
  let syncedChapters = 0;
  let syncedPersonas = 0;
  let wroteNewIntegration = false;
  let hadExistingIntegration = false;

  try {
    // Stage 1: Validate & probe Author Supabase + AI key
    if (!params.config.ai?.apiKey) {
      throw new Error("An AI provider key (OpenAI or Gemini) is required to activate.");
    }
    const authorClient = await createRoomSupabaseClient(params.config.supabase);
    const { error: probeError } = await authorClient.from("chapters").select("id").limit(1);
    if (probeError) {
      throw new Error(`Author Supabase probe failed: ${probeError.message}`);
    }
    steps.push({
      key: "validate",
      label: "Validate keys & probe Author Supabase",
      status: "done",
      detail: `Connected to ${params.config.supabase.url} with ${params.config.ai.provider} AI.`,
    });

    // Stage 2: Encrypt & store in Vault
    const { data: priorIntegration } = await mainDb
      .from("room_integrations")
      .select("room_id")
      .eq("room_id", params.roomId)
      .maybeSingle();
    hadExistingIntegration = Boolean(priorIntegration);

    const webhookSecretGenerated = !params.config.syncWebhookSecret;
    const finalConfig: RoomIntegrationConfig = {
      ...params.config,
      syncWebhookSecret: params.config.syncWebhookSecret ?? generateWebhookSecret(),
    };
    const encrypted = await encryptRoomIntegration(finalConfig);
    const { error: vaultErr } = await mainDb.from("room_integrations").upsert({
      room_id: params.roomId,
      config_ciphertext: encrypted.ciphertext,
      config_nonce: encrypted.nonce,
      key_version: encrypted.keyVersion,
    });
    if (vaultErr) throw new Error(`Vault write failed: ${vaultErr.message}`);
    wroteNewIntegration = !hadExistingIntegration;
    invalidateRoomIntegrationCache(params.roomId);
    steps.push({
      key: "vault",
      label: "Encrypt & store secrets in Vault",
      status: "done",
      detail: "AES-256-GCM encrypted in room_integrations.",
    });

    // Stage 3: Bootstrap Author dataset & Sanctuary Author Chat Room
    try {
      const { data: watcherCfg } = await authorClient
        .from("watcher_config")
        .select("id")
        .eq("id", true)
        .maybeSingle();
      if (!watcherCfg) {
        await authorClient.from("watcher_config").insert({
          id: true,
          name: "The Watcher",
          system_prompt: `You are The Watcher, private literary assistant for ${params.roomTitle}.`,
        });
      }
    } catch {
      // Author DB may use platform watcher_config or custom schema
    }

    await mainDb.from("chat_rooms").upsert(
      {
        slug: `author-${params.roomSlug}`,
        name: `${params.roomTitle} — Author Room`,
        description: `Sanctuary Author Chat Room for ${params.authorName}.`,
        kind: "author",
      },
      { onConflict: "slug" },
    );

    steps.push({
      key: "bootstrap",
      label: "Bootstrap Author dataset & Author Room",
      status: "done",
      detail: `Provisioned author-${params.roomSlug} hall and verified Watcher config.`,
    });

    // Stage 4: Migrate any existing platform data to Author DB & activate sanctuary
    const isCustomAuthorDb =
      Boolean(process.env.SUPABASE_URL) &&
      new URL(params.config.supabase.url).origin !== new URL(process.env.SUPABASE_URL!).origin;

    if (isCustomAuthorDb) {
      const migration = await migratePlatformDataToAuthorDb({
        roomId: params.roomId,
        roomSlug: params.roomSlug,
        mainClient: params.mainClient,
        authorClient,
      });
      syncedChapters = migration.migratedChapters;
      syncedPersonas = migration.migratedPersonas;
    }

    invalidateRoomMemoryCache(params.roomSlug);
    invalidateRoomMemoryCache(params.roomId);

    const { error: pubErr } = await mainDb
      .from("rooms")
      .update({ status: "published" })
      .eq("id", params.roomId);
    if (pubErr) throw new Error(`Activation failed: ${pubErr.message}`);

    steps.push({
      key: "sync_activate",
      label: "Migrate platform data & activate ephemeral streaming",
      status: "done",
      detail: isCustomAuthorDb
        ? `Migrated ${syncedChapters} chapter(s) and ${syncedPersonas} persona(s) to Author DB; BYOK readers stream via temporary memory.`
        : "Sanctuary activated on platform-allocated storage.",
    });

    try {
      await mainDb.from("sanctuary_provisioning_runs").insert({
        room_id: params.roomId,
        triggered_by: params.userId,
        status: "succeeded",
        steps_json: steps,
        synced_chapters: syncedChapters,
        synced_personas: syncedPersonas,
      });
    } catch {
      // Audit table migration may not be applied yet
    }

    return {
      ok: true,
      steps,
      syncedChapters,
      syncedPersonas,
      webhookSecretGenerated,
    };
  } catch (err) {
    // Best-effort rollback: if this run inserted a brand-new integration row and a
    // later stage failed, remove it so the sanctuary does not remain half-provisioned.
    if (wroteNewIntegration) {
      try {
        await mainDb.from("room_integrations").delete().eq("room_id", params.roomId);
        invalidateRoomIntegrationCache(params.roomId);
      } catch {
        // leave error reporting intact
      }
    }
    const message = err instanceof Error ? err.message : "Provisioning failed.";
    steps.push({
      key: "sync_activate",
      label: "Provisioning halted",
      status: "failed",
      detail: message,
    });
    try {
      await mainDb.from("sanctuary_provisioning_runs").insert({
        room_id: params.roomId,
        triggered_by: params.userId,
        status: "failed",
        steps_json: steps,
        synced_chapters: syncedChapters,
        synced_personas: syncedPersonas,
        error_message: message,
      });
    } catch {
      // ignore audit failure
    }
    throw err;
  }
}
