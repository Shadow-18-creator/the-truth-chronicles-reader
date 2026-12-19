import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  decryptRoomIntegration,
  encryptRoomIntegration,
  getActiveMasterKeyVersion,
  type RoomIntegrationConfig,
} from "@/lib/room-integrations.server";

function makeBase64Key(fillByte: number): string {
  const bytes = new Uint8Array(32).fill(fillByte);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

describe("Vault AES-GCM Encryption & Master-Key Rotation", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    process.env.ROOM_CREDENTIALS_MASTER_KEY = makeBase64Key(7);
    delete process.env.ROOM_CREDENTIALS_MASTER_KEY_V2;
    delete process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  const sampleConfig: RoomIntegrationConfig = {
    supabase: {
      url: "https://author.supabase.co",
      publishableKey: "anon-key",
      serviceRoleKey: "service-role-key",
    },
    ai: { provider: "openai", apiKey: "sk-test-123" },
    tinyfishApiKey: "tf-test-456",
  };

  it("encrypts and decrypts sanctuary credentials with version 1 by default", async () => {
    expect(getActiveMasterKeyVersion()).toBe(1);
    const encrypted = await encryptRoomIntegration(sampleConfig);
    expect(encrypted.keyVersion).toBe(1);
    expect(encrypted.ciphertext).not.toContain("service-role-key");

    const decrypted = await decryptRoomIntegration(
      encrypted.ciphertext,
      encrypted.nonce,
      encrypted.keyVersion,
    );
    expect(decrypted).toEqual(sampleConfig);
  });

  it("supports rotating to V2 while still decrypting V1 records", async () => {
    const v1Encrypted = await encryptRoomIntegration(sampleConfig, 1);

    process.env.ROOM_CREDENTIALS_MASTER_KEY_V2 = makeBase64Key(42);
    process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION = "2";
    expect(getActiveMasterKeyVersion()).toBe(2);

    // Old V1 payload still decrypts using V1 key
    const decryptedOld = await decryptRoomIntegration(v1Encrypted.ciphertext, v1Encrypted.nonce, 1);
    expect(decryptedOld).toEqual(sampleConfig);

    // Re-encrypted V2 payload decrypts using V2 key
    const v2Encrypted = await encryptRoomIntegration(decryptedOld);
    expect(v2Encrypted.keyVersion).toBe(2);
    const decryptedNew = await decryptRoomIntegration(v2Encrypted.ciphertext, v2Encrypted.nonce, 2);
    expect(decryptedNew).toEqual(sampleConfig);
  });

  it("rejects tampered ciphertext or invalid key version configuration", async () => {
    const encrypted = await encryptRoomIntegration(sampleConfig, 1);
    const tampered = "A" + encrypted.ciphertext.slice(1);
    await expect(
      decryptRoomIntegration(tampered, encrypted.nonce, encrypted.keyVersion),
    ).rejects.toThrow();

    process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION = "0";
    expect(() => getActiveMasterKeyVersion()).toThrow(
      "ROOM_CREDENTIALS_ACTIVE_KEY_VERSION must be a positive integer.",
    );
  });

  it("produces unique ciphertexts for identical secrets (random 12-byte nonce)", async () => {
    const e1 = await encryptRoomIntegration(sampleConfig, 1);
    const e2 = await encryptRoomIntegration(sampleConfig, 1);
    expect(e1.nonce).not.toBe(e2.nonce);
    expect(e1.ciphertext).not.toBe(e2.ciphertext);
  });

  it("rejects wrong master key, missing master key, invalid key length, and unknown key versions", async () => {
    const encrypted = await encryptRoomIntegration(sampleConfig, 1);

    // Wrong key
    process.env.ROOM_CREDENTIALS_MASTER_KEY = makeBase64Key(99);
    await expect(
      decryptRoomIntegration(encrypted.ciphertext, encrypted.nonce, 1),
    ).rejects.toThrow();

    // Missing master key
    delete process.env.ROOM_CREDENTIALS_MASTER_KEY;
    await expect(encryptRoomIntegration(sampleConfig, 1)).rejects.toThrow(
      "ROOM_CREDENTIALS_MASTER_KEY",
    );

    // Invalid key length (16 bytes instead of 32)
    process.env.ROOM_CREDENTIALS_MASTER_KEY = btoa("short-16-byte-ky");
    await expect(encryptRoomIntegration(sampleConfig, 1)).rejects.toThrow("32-byte");

    // Unknown key version (V9 without ROOM_CREDENTIALS_MASTER_KEY_V9)
    process.env.ROOM_CREDENTIALS_MASTER_KEY = makeBase64Key(7);
    await expect(decryptRoomIntegration(encrypted.ciphertext, encrypted.nonce, 9)).rejects.toThrow(
      "ROOM_CREDENTIALS_MASTER_KEY_V9",
    );
  });
});
