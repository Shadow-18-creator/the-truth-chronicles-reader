import { describe, expect, it } from "vitest";
import {
  getClientIpFromRequest,
  getKeeperIpRateLimitKey,
  getKeeperVisitorRateLimitKey,
  isKeeperVisitorId,
  KEEPER_ANONYMOUS_BURST_LIMIT,
  KEEPER_DAILY_LIMIT,
  KEEPER_IP_BURST_LIMIT,
  KEEPER_IP_DAILY_LIMIT,
  KEEPER_NAME,
} from "@/lib/keeper";

describe("The Keeper public companion safeguards", () => {
  it("exposes expected identity and rate-limit constants", () => {
    expect(KEEPER_NAME).toBe("The Keeper");
    expect(KEEPER_DAILY_LIMIT).toBe(50);
    expect(KEEPER_ANONYMOUS_BURST_LIMIT).toBe(8);
    expect(KEEPER_IP_BURST_LIMIT).toBe(40);
    expect(KEEPER_IP_DAILY_LIMIT).toBe(300);
  });

  it("validates UUID visitor identifiers strictly", () => {
    expect(isKeeperVisitorId("87b330e9-dcb3-4a28-a74e-9ab6c4331234")).toBe(true);
    expect(isKeeperVisitorId("87B330E9-DCB3-4A28-A74E-9AB6C4331234")).toBe(true);
    expect(isKeeperVisitorId("not-a-visitor-id")).toBe(false);
    expect(isKeeperVisitorId("")).toBe(false);
    expect(isKeeperVisitorId(null)).toBe(false);
  });

  it("never collapses unidentified visitors into a single shared rate-limit bucket", () => {
    expect(getKeeperVisitorRateLimitKey("87b330e9-dcb3-4a28-a74e-9ab6c4331234", null)).toBe(
      "keeper_session_87b330e9-dcb3-4a28-a74e-9ab6c4331234",
    );
    expect(getKeeperVisitorRateLimitKey(null, null)).toBeNull();
    expect(getKeeperVisitorRateLimitKey("invalid", null)).toBeNull();
    expect(
      getKeeperVisitorRateLimitKey("87b330e9-dcb3-4a28-a74e-9ab6c4331234", "keeper_ip_hash"),
    ).toBe("keeper_visitor_87b330e9-dcb3-4a28-a74e-9ab6c4331234");
    expect(getKeeperVisitorRateLimitKey("invalid", "keeper_ip_hash")).toBe("keeper_ip_hash");
  });

  it("hashes IP addresses into deterministic non-reversible rate-limit keys", async () => {
    const ipKey = await getKeeperIpRateLimitKey("203.0.113.42");
    expect(ipKey).toMatch(/^keeper_ip_[0-9a-f]{64}$/);
    expect(ipKey).not.toContain("203.0.113.42");

    const sameIpWithWhitespace = await getKeeperIpRateLimitKey("  203.0.113.42  ");
    expect(sameIpWithWhitespace).toBe(ipKey);

    expect(await getKeeperIpRateLimitKey("")).toBeNull();
    expect(await getKeeperIpRateLimitKey(null)).toBeNull();
  });

  it("extracts client IP across Cloudflare, x-real-ip, and x-forwarded-for headers", () => {
    const cfReq = new Request("https://example.com", {
      headers: { "cf-connecting-ip": "198.51.100.1", "x-forwarded-for": "203.0.113.9" },
    });
    expect(getClientIpFromRequest(cfReq)).toBe("198.51.100.1");

    const realIpReq = new Request("https://example.com", {
      headers: { "x-real-ip": "198.51.100.2" },
    });
    expect(getClientIpFromRequest(realIpReq)).toBe("198.51.100.2");

    const fwdReq = new Request("https://example.com", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    expect(getClientIpFromRequest(fwdReq)).toBe("203.0.113.10");

    expect(getClientIpFromRequest(new Request("https://example.com"))).toBeNull();
  });
});
