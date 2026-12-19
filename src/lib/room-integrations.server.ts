import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { asRoomPlatformClient } from "@/lib/room-database.types";

export const PRIMARY_ROOM_SLUG = "the-boy-who-saw-the-truth";

export type RoomIntegrationConfig = {
  supabase: {
    url: string;
    publishableKey: string;
    serviceRoleKey: string;
  };
  ai?: {
    provider: "openai" | "gemini";
    apiKey?: string;
  };
  voice?: {
    provider: "elevenlabs";
    apiKey: string;
    voiceId: string;
  };
  tinyfishApiKey?: string;
  syncWebhookSecret?: string;
};

type EncryptedConfig = {
  ciphertext: string;
  nonce: string;
  keyVersion: number;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function encodeBase64(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function toArrayBuffer(value: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(value.byteLength);
  new Uint8Array(buffer).set(value);
  return buffer;
}

/** Returns the active master key version (`ROOM_CREDENTIALS_ACTIVE_KEY_VERSION`, default 1). */
export function getActiveMasterKeyVersion(): number {
  const raw = process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION?.trim();
  if (!raw || raw === "undefined") return 1;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    throw new Error("ROOM_CREDENTIALS_ACTIVE_KEY_VERSION must be a positive integer.");
  }
  return parsed;
}

async function getEncryptionKey(keyVersion = 1): Promise<CryptoKey> {
  const versionedEnvName = `ROOM_CREDENTIALS_MASTER_KEY_V${keyVersion}`;
  const encoded =
    process.env[versionedEnvName]?.trim() ||
    (keyVersion === 1 || keyVersion === getActiveMasterKeyVersion()
      ? process.env.ROOM_CREDENTIALS_MASTER_KEY?.trim()
      : undefined);

  if (!encoded) {
    throw new Error(
      `Missing required server environment variable: ${keyVersion === 1 ? "ROOM_CREDENTIALS_MASTER_KEY" : versionedEnvName}`,
    );
  }

  const raw = decodeBase64(encoded);
  if (raw.byteLength !== 32) {
    throw new Error(
      `${versionedEnvName} / ROOM_CREDENTIALS_MASTER_KEY must be a base64-encoded 32-byte key.`,
    );
  }

  return crypto.subtle.importKey("raw", toArrayBuffer(raw), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

export async function encryptRoomIntegration(
  config: RoomIntegrationConfig,
  keyVersion = getActiveMasterKeyVersion(),
): Promise<EncryptedConfig> {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(nonce) },
    await getEncryptionKey(keyVersion),
    toArrayBuffer(encoder.encode(JSON.stringify(config))),
  );

  return {
    ciphertext: encodeBase64(new Uint8Array(ciphertext)),
    nonce: encodeBase64(nonce),
    keyVersion,
  };
}

export async function decryptRoomIntegration(
  ciphertext: string,
  nonce: string,
  keyVersion = 1,
): Promise<RoomIntegrationConfig> {
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(decodeBase64(nonce)) },
    await getEncryptionKey(keyVersion),
    toArrayBuffer(decodeBase64(ciphertext)),
  );

  return JSON.parse(decoder.decode(plaintext)) as RoomIntegrationConfig;
}

const CACHE_TTL_MS = 60_000;
const integrationCache = new Map<
  string,
  { config: RoomIntegrationConfig | null; expiresAt: number }
>();
const clientCache = new Map<string, { client: SupabaseClient<Database>; expiresAt: number }>();

/** Clears cached integration config and Supabase client for a sanctuary after key updates. */
export function invalidateRoomIntegrationCache(roomId: string): void {
  integrationCache.delete(roomId);
  clientCache.delete(roomId);
}

export async function getRoomIntegration(roomId: string): Promise<RoomIntegrationConfig | null> {
  const cached = integrationCache.get(roomId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.config;
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await asRoomPlatformClient(supabaseAdmin)
    .from("room_integrations")
    .select("config_ciphertext, config_nonce, key_version")
    .eq("room_id", roomId)
    .maybeSingle();

  if (error) throw new Error(`Could not load room integration: ${error.message}`);
  const config = data
    ? await decryptRoomIntegration(data.config_ciphertext, data.config_nonce, data.key_version ?? 1)
    : null;
  integrationCache.set(roomId, { config, expiresAt: Date.now() + CACHE_TTL_MS });
  return config;
}

export async function getRoomDatabase(roomId: string, roomSlug: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const integration = await getRoomIntegration(roomId).catch(() => null);

  if (roomSlug === PRIMARY_ROOM_SLUG && !integration?.supabase?.url) {
    return {
      client: asRoomPlatformClient(supabaseAdmin),
      integration,
      usesPlatformDatabase: true,
    };
  }

  if (!integration) throw new Error("This sanctuary has not connected its database yet.");
  const cachedClient = clientCache.get(roomId);
  if (cachedClient && cachedClient.expiresAt > Date.now()) {
    return {
      client: asRoomPlatformClient(cachedClient.client),
      integration,
      usesPlatformDatabase: false,
    };
  }

  const roomClient = await createRoomSupabaseClient(integration.supabase);
  clientCache.set(roomId, { client: roomClient, expiresAt: Date.now() + CACHE_TTL_MS });
  return {
    client: asRoomPlatformClient(roomClient),
    integration,
    usesPlatformDatabase: false,
  };
}

export async function createRoomSupabaseClient(
  config: RoomIntegrationConfig["supabase"],
): Promise<SupabaseClient<Database>> {
  const url = new URL(config.url);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co")) {
    throw new Error("Room Supabase URL must use an https://<project>.supabase.co host.");
  }

  return createClient<Database>(url.origin, config.serviceRoleKey, {
    auth: {
      storage: undefined,
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
