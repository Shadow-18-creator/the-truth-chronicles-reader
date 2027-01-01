import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  decryptRoomIntegration,
  decryptVaultPayload,
  encryptRoomIntegration,
  encryptVaultPayload,
  generateClaimToken,
  hashClaimToken,
  maskEmail,
  timingSafeEqualString,
} from "../src/lib/room-integrations.server";

const root = resolve(__dirname, "..");

beforeEach(() => {
  // Deterministic 32-byte test key (base64). Never used in production.
  process.env.ROOM_CREDENTIALS_MASTER_KEY = Buffer.alloc(32, 7).toString("base64");
  process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION = "1";
});

describe("AES-256-GCM encrypted owner invites & backend vault", () => {
  it("encrypts and decrypts invited emails with random nonces and detects tampering", async () => {
    const a = await encryptVaultPayload("author@gmail.com");
    const b = await encryptVaultPayload("author@gmail.com");

    expect(a.ciphertext).not.toBe("author@gmail.com");
    expect(a.nonce).not.toBe(b.nonce);
    expect(await decryptVaultPayload(a.ciphertext, a.nonce, a.keyVersion)).toBe("author@gmail.com");

    // Flip one character in ciphertext -> GCM authentication tag must fail.
    const tampered = `${a.ciphertext.slice(0, -2)}${a.ciphertext.endsWith("A") ? "B" : "A"}=`;
    await expect(decryptVaultPayload(tampered, a.nonce, a.keyVersion)).rejects.toThrow();
  });

  it("encrypts full RoomIntegrationConfig (URL, Supabase keys, AI, voice, TinyFish) in GCM", async () => {
    const cfg = {
      supabase: {
        url: "https://example-project.supabase.co",
        publishableKey: "sb_publishable_test_123",
        serviceRoleKey: "sb_secret_test_456",
      },
      ai: { provider: "gemini" as const, apiKey: "AIzaTestKey" },
      voice: { provider: "elevenlabs" as const, apiKey: "el_test", voiceId: "voice_123" },
      tinyfishApiKey: "tf_test_789",
    };

    const enc = await encryptRoomIntegration(cfg);
    expect(enc.ciphertext).not.toContain("example-project.supabase.co");
    expect(enc.ciphertext).not.toContain("sb_secret_test_456");
    expect(enc.ciphertext).not.toContain("AIzaTestKey");

    const dec = await decryptRoomIntegration(enc.ciphertext, enc.nonce, enc.keyVersion);
    expect(dec).toEqual(cfg);
  });

  it("generates unique random claim tokens and stores only SHA-256 hashes", async () => {
    const t1 = generateClaimToken();
    const t2 = generateClaimToken();
    expect(t1.length).toBeGreaterThanOrEqual(40);
    expect(t1).not.toBe(t2);

    const h1 = await hashClaimToken(t1);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(h1).not.toBe(t1);
    expect(await hashClaimToken(t1)).toBe(h1);
  });

  it("uses constant-time equality and masks emails for UI display", () => {
    expect(timingSafeEqualString("author@gmail.com", "author@gmail.com")).toBe(true);
    expect(timingSafeEqualString("author@gmail.com", "other@gmail.com")).toBe(false);
    expect(timingSafeEqualString("short", "longer-string")).toBe(false);
    expect(maskEmail("author@gmail.com")).toBe("au***@gmail.com");
  });

  it("locks sanctuary_owner_invites down to service_role only", () => {
    const sql = readFileSync(
      resolve(root, "supabase/migrations/20270101120000_sanctuary_owner_invites.sql"),
      "utf8",
    );
    expect(sql).toContain("REVOKE ALL ON TABLE public.sanctuary_owner_invites FROM PUBLIC, anon, authenticated;");
    expect(sql).toContain("GRANT ALL ON TABLE public.sanctuary_owner_invites TO service_role;");
  });
});
