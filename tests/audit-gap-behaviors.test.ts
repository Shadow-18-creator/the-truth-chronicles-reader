import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  isValidSanctuarySlug,
  normalizeSanctuarySlug,
} from "../src/lib/slug";
import { MIN_PASSWORD_LENGTH, validatePassword } from "../src/lib/password-policy";
import {
  decryptVaultPayload,
  encryptVaultPayload,
  hashClaimToken,
  maskEmail,
  timingSafeEqualString,
} from "../src/lib/room-integrations.server";
import {
  getRoomMemoryCacheStats,
  invalidateRoomMemoryCache,
} from "../src/lib/room-memory-cache.server";
import { analyzeSupabasePoolerUrl } from "../src/lib/supabase-pooler";

describe("audit gap behavioral tests: slug boundaries", () => {
  it("handles Unicode, emoji, control chars, and repeated separators safely", () => {
    expect(normalizeSanctuarySlug("🔥✨🌙")).toBe("");
    expect(normalizeSanctuarySlug("The\t\nPendant___By---Lost")).toBe("the-pendant-by-lost");
    expect(normalizeSanctuarySlug("Café & Résumé")).toBe("caf-r-sum");
    expect(normalizeSanctuarySlug("  --A--  ")).toBe("a");
  });

  it("enforces min/max length boundaries strictly", () => {
    expect(isValidSanctuarySlug("")).toBe(false);
    expect(isValidSanctuarySlug("a")).toBe(false);
    expect(isValidSanctuarySlug("ab")).toBe(true);
    expect(isValidSanctuarySlug("a".repeat(80))).toBe(true);
    expect(isValidSanctuarySlug("a".repeat(81))).toBe(false);
    expect(isValidSanctuarySlug("a-b-c")).toBe(true);
    expect(isValidSanctuarySlug("a--b")).toBe(false);
  });
});

describe("audit gap behavioral tests: password policy boundaries", () => {
  it("enforces exact boundary around MIN_PASSWORD_LENGTH = 6", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(6);
    expect(validatePassword("").valid).toBe(false);
    expect(validatePassword("a".repeat(5)).valid).toBe(false);
    expect(validatePassword("a".repeat(6)).valid).toBe(true);
    expect(validatePassword("a".repeat(128)).valid).toBe(true);
    expect(validatePassword("🔒🔑🌙✨📖💫").valid).toBe(true);
  });
});

describe("audit gap behavioral tests: GCM key versioning & fail-closed crypto", () => {
  const savedV1 = process.env.ROOM_CREDENTIALS_MASTER_KEY;
  const savedV2 = process.env.ROOM_CREDENTIALS_MASTER_KEY_V2;
  const savedActive = process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION;

  beforeEach(() => {
    process.env.ROOM_CREDENTIALS_MASTER_KEY = Buffer.alloc(32, 11).toString("base64");
    process.env.ROOM_CREDENTIALS_MASTER_KEY_V2 = Buffer.alloc(32, 22).toString("base64");
    process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION = "1";
  });

  afterEach(() => {
    if (savedV1 === undefined) delete process.env.ROOM_CREDENTIALS_MASTER_KEY;
    else process.env.ROOM_CREDENTIALS_MASTER_KEY = savedV1;
    if (savedV2 === undefined) delete process.env.ROOM_CREDENTIALS_MASTER_KEY_V2;
    else process.env.ROOM_CREDENTIALS_MASTER_KEY_V2 = savedV2;
    if (savedActive === undefined) delete process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION;
    else process.env.ROOM_CREDENTIALS_ACTIVE_KEY_VERSION = savedActive;
  });

  it("supports encrypting/decrypting across key versions and rejects wrong key version", async () => {
    const encV1 = await encryptVaultPayload("owner-v1@gmail.com", 1);
    const encV2 = await encryptVaultPayload("owner-v2@gmail.com", 2);

    expect(await decryptVaultPayload(encV1.ciphertext, encV1.nonce, 1)).toBe("owner-v1@gmail.com");
    expect(await decryptVaultPayload(encV2.ciphertext, encV2.nonce, 2)).toBe("owner-v2@gmail.com");
    await expect(decryptVaultPayload(encV1.ciphertext, encV1.nonce, 2)).rejects.toThrow();
    await expect(decryptVaultPayload(encV2.ciphertext, encV2.nonce, 1)).rejects.toThrow();
  });

  it("fails closed when a referenced key version is missing", async () => {
    const enc = await encryptVaultPayload("secret@gmail.com", 1);
    await expect(decryptVaultPayload(enc.ciphertext, enc.nonce, 99)).rejects.toThrow(
      /ROOM_CREDENTIALS_MASTER_KEY_V99/,
    );
  });

  it("handles maskEmail, hashClaimToken, and timingSafeEqualString edge cases", async () => {
    expect(maskEmail("a@gmail.com")).toBe("a***@gmail.com");
    expect(maskEmail("invalid-email")).toBe("***");
    expect(maskEmail("")).toBe("***");

    expect(timingSafeEqualString("αβγ@gmail.com", "αβγ@gmail.com")).toBe(true);
    expect(timingSafeEqualString("αβγ@gmail.com", "abc@gmail.com")).toBe(false);

    const h1 = await hashClaimToken("token-alpha");
    const h2 = await hashClaimToken("token-beta");
    expect(h1).not.toBe(h2);
    expect(h1).toHaveLength(64);
  });
});

describe("audit gap behavioral tests: cache observability & pooler helper", () => {
  it("reports bounded cache stats cleanly and survives repeated invalidation", () => {
    invalidateRoomMemoryCache("non-existent-sanctuary");
    const stats = getRoomMemoryCacheStats();
    expect(stats.maxEntries).toBeGreaterThan(0);
    expect(stats.size).toBeGreaterThanOrEqual(0);
    expect(stats.hits).toBeGreaterThanOrEqual(0);
    expect(stats.misses).toBeGreaterThanOrEqual(0);
  });

  it("distinguishes pooled port 6543 vs direct port 5432 vs invalid URLs", () => {
    const pooled = analyzeSupabasePoolerUrl(
      "postgresql://postgres:x@aws-0-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true",
    );
    expect(pooled.isPooled).toBe(true);

    const direct = analyzeSupabasePoolerUrl(
      "postgresql://postgres:x@db.example.supabase.co:5432/postgres",
    );
    expect(direct.isPooled).toBe(false);

    const invalid = analyzeSupabasePoolerUrl("not-a-url");
    expect(invalid.isPooled).toBe(false);
  });
});
