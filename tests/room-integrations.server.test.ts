import crypto from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  decryptRoomIntegration,
  encryptRoomIntegration,
  PRIMARY_ROOM_SLUG,
  type RoomIntegrationConfig,
} from "@/lib/room-integrations.server";

const originalMasterKey = process.env.ROOM_CREDENTIALS_MASTER_KEY;

afterEach(() => {
  process.env.ROOM_CREDENTIALS_MASTER_KEY = originalMasterKey;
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
});
