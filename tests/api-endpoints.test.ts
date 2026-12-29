import { describe, expect, it } from "vitest";
import {
  getKeeperIpRateLimitKey,
  getKeeperVisitorRateLimitKey,
  isKeeperVisitorId,
} from "../src/lib/keeper";
import { isValidSanctuaryThemeId } from "../src/lib/sanctuary-themes";
import { TRANSLATION_LANGUAGES } from "../src/lib/translation-catalog";

describe("API Validation & Contract Tests", () => {
  it("validates Keeper visitor UUIDs strictly and rejects malformed identifiers", () => {
    const validUuid = "550e8400-e29b-41d4-a716-446655440000";
    expect(isKeeperVisitorId(validUuid)).toBe(true);
    expect(isKeeperVisitorId("not-a-uuid")).toBe(false);
    expect(isKeeperVisitorId("")).toBe(false);
    expect(isKeeperVisitorId(null)).toBe(false);
  });

  it("never collapses unidentified Keeper visitors into a shared bucket", () => {
    expect(getKeeperVisitorRateLimitKey(null, null)).toBeNull();
    expect(getKeeperVisitorRateLimitKey("bad-id", null)).toBeNull();
    const key = getKeeperVisitorRateLimitKey("550e8400-e29b-41d4-a716-446655440000", null);
    expect(key).toBe("keeper_session_550e8400-e29b-41d4-a716-446655440000");
  });

  it("hashes IP addresses before storing rate-limit keys", async () => {
    const rawIp = "203.0.113.42";
    const key = await getKeeperIpRateLimitKey(rawIp);
    expect(key).toMatch(/^keeper_ip_[0-9a-f]{64}$/);
    expect(key).not.toContain(rawIp);
    expect(await getKeeperIpRateLimitKey(null)).toBeNull();
    expect(await getKeeperIpRateLimitKey("   ")).toBeNull();
  });

  it("validates sanctuary theme IDs against the 10-theme allowlist", () => {
    expect(isValidSanctuaryThemeId("obsidian-gold")).toBe(true);
    expect(isValidSanctuaryThemeId("dusk-blossom")).toBe(true);
    expect(isValidSanctuaryThemeId("drop table rooms")).toBe(false);
    expect(isValidSanctuaryThemeId("")).toBe(false);
  });

  it("ensures all supported translation languages have unique codes and valid directions", () => {
    const codes = TRANSLATION_LANGUAGES.map((l) => l.code);
    expect(new Set(codes).size).toBe(TRANSLATION_LANGUAGES.length);
    for (const lang of TRANSLATION_LANGUAGES) {
      if (lang.dir !== undefined) {
        expect(["ltr", "rtl"]).toContain(lang.dir);
      }
      expect(lang.name.length).toBeGreaterThan(0);
    }
  });
});
