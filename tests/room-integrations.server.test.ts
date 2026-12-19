import crypto from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  decryptRoomIntegration,
  encryptRoomIntegration,
  getActiveMasterKeyVersion,
  PRIMARY_ROOM_SLUG,
  type RoomIntegrationConfig,
} from "@/lib/room-integrations.server";

const originalMasterKey = process.env.ROOM_CREDENTIALS_MASTER_KEY;
const originalKeyV1 = process.env.ROOM_CREDENTIALS_MASTER_KEY_V1;
const originalKeyV2 = process.env.ROOM_CREDENTIALS_MASTER_KEY_V2;
const originalActiveVer = process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION;

afterEach(() => {
  if (originalMasterKey === undefined) delete process.env.ROOM_CREDENTIALS_MASTER_KEY;
  else process.env.ROOM_CREDENTIALS_MASTER_KEY = originalMasterKey;
  if (originalKeyV1 === undefined) delete process.env.ROOM_CREDENTIALS_MASTER_KEY_V1;
  else process.env.ROOM_CREDENTIALS_MASTER_KEY_V1 = originalKeyV1;
  if (originalKeyV2 === undefined) delete process.env.ROOM_CREDENTIALS_MASTER_KEY_V2;
  else process.env.ROOM_CREDENTIALS_MASTER_KEY_V2 = originalKeyV2;
  if (originalActiveVer === undefined) delete process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION;
  else process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION = originalActiveVer;
});

describe("Room integration vault (AES-GCM)", () => {
  it("defines the primary sanctuary slug", () => {
    expect(PRIMARY_ROOM_SLUG).toBe("the-boy-who-saw-the-truth");
  });

  it("encrypts and decrypts room credentials round-trip", async () => {
    process.env.ROOM_CREDENTIALS_MASTER_KEY = crypto.randomBytes(32).toString("base64");
    const sampleConfig: RoomIntegrationConfig = {
      supabase: {
        url: "https://example.supabase.co",
        publishableKey: "sb_publishable_example",
        serviceRoleKey: "sb_secret_example",
      },
      ai: {
        provider: "openai",
        apiKey: "sk-test-123",
      },
      voice: {
        provider: "elevenlabs",
        apiKey: "el-test-456",
        voiceId: "voice-1",
      },
    };

    const encrypted = await encryptRoomIntegration(sampleConfig);
    expect(encrypted.ciphertext).toBeTruthy();
    expect(encrypted.nonce).toBeTruthy();
    expect(encrypted.ciphertext).not.toContain("sb_secret_example");

    const decrypted = await decryptRoomIntegration(encrypted.ciphertext, encrypted.nonce);
    expect(decrypted).toEqual(sampleConfig);
  });

  it("fails when ROOM_CREDENTIALS_MASTER_KEY is missing or wrong length", async () => {
    delete process.env.ROOM_CREDENTIALS_MASTER_KEY;
    await expect(
      encryptRoomIntegration({
        supabase: { url: "https://a.co", publishableKey: "k", serviceRoleKey: "s" },
      }),
    ).rejects.toThrow("ROOM_CREDENTIALS_MASTER_KEY");

    process.env.ROOM_CREDENTIALS_MASTER_KEY = crypto.randomBytes(16).toString("base64");
    await expect(
      encryptRoomIntegration({
        supabase: { url: "https://a.co", publishableKey: "k", serviceRoleKey: "s" },
      }),
    ).rejects.toThrow("32-byte key");
  });

  it("supports versioned master-key rotation (v1 -> v2)", async () => {
    const keyV1 = crypto.randomBytes(32).toString("base64");
    const keyV2 = crypto.randomBytes(32).toString("base64");
    process.env.ROOM_CREDENTIALS_MASTER_KEY_V1 = keyV1;
    process.env.ROOM_CREDENTIALS_MASTER_KEY_V2 = keyV2;
    process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION = "1";

    const config: RoomIntegrationConfig = {
      supabase: { url: "https://v1.supabase.co", publishableKey: "p1", serviceRoleKey: "s1" },
    };
    const encV1 = await encryptRoomIntegration(config);
    expect(encV1.keyVersion).toBe(1);

    // Rotate active version to v2 while keeping v1 available for decryption
    process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION = "2";
    expect(getActiveMasterKeyVersion()).toBe(2);

    const decryptedOld = await decryptRoomIntegration(encV1.ciphertext, encV1.nonce, 1);
    expect(decryptedOld).toEqual(config);

    const encV2 = await encryptRoomIntegration(decryptedOld);
    expect(encV2.keyVersion).toBe(2);
    expect(await decryptRoomIntegration(encV2.ciphertext, encV2.nonce, 2)).toEqual(config);
  });
});
