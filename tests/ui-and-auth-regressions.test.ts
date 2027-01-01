import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MIN_PASSWORD_LENGTH, validatePassword } from "../src/lib/password-policy";

const root = resolve(__dirname, "..");

describe("password policy (medium passwords allowed)", () => {
  it("accepts simple and medium passwords with 6+ characters", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(6);
    expect(validatePassword("abc123")).toEqual({ valid: true });
    expect(validatePassword("hello123")).toEqual({ valid: true });
    expect(validatePassword("shadow2027")).toEqual({ valid: true });
    expect(validatePassword("LostChild")).toEqual({ valid: true });
  });

  it("rejects passwords shorter than 6 characters", () => {
    const res = validatePassword("12345");
    expect(res.valid).toBe(false);
    if (!res.valid) expect(res.message).toContain("6");
  });
});

describe("sanctuary hub, explore & header UI regressions", () => {
  it("removes individual sanctuary links from SiteHeader navItems", () => {
    const src = readFileSync(resolve(root, "src/components/SiteHeader.tsx"), "utf8");
    expect(src).not.toContain('label: "The Boy Who Saw The Truth"');
    expect(src).not.toContain('label: "Astral Veil"');
    expect(src).toContain('label: "Sanctuaries"');
  });

  it("links Explore Enter Sanctuary button directly to /sanctuary/$roomSlug", () => {
    const src = readFileSync(resolve(root, "src/routes/explore.tsx"), "utf8");
    expect(src).toContain('to="/sanctuary/$roomSlug"');
    expect(src).not.toContain('to="/" search={{ room: room.slug }}');
  });

  it("renders cover_url and banner_url safely with isolate stacking context", () => {
    const indexSrc = readFileSync(resolve(root, "src/routes/index.tsx"), "utf8");
    const exploreSrc = readFileSync(resolve(root, "src/routes/explore.tsx"), "utf8");

    expect(indexSrc).toContain("relative isolate overflow-hidden");
    expect(indexSrc).toContain("room.cover_url");
    expect(indexSrc).toContain("room.banner_url");
    expect(indexSrc).toContain("/^https?:\\/\\//i.test(room.cover_url)");

    expect(exploreSrc).toContain("room.cover_url");
    expect(exploreSrc).toContain("room.banner_url");
    expect(exploreSrc).toContain("/^https?:\\/\\//i.test(room.cover_url)");
  });

  it("wires encrypted email owner invite route and super-admin UI", () => {
    const adminSrc = readFileSync(resolve(root, "src/routes/super-admin.tsx"), "utf8");
    const claimSrc = readFileSync(resolve(root, "src/routes/claim-sanctuary.tsx"), "utf8");

    expect(adminSrc).toContain("inviteSanctuaryOwnerByEmail");
    expect(adminSrc).toContain("Assign / Invite by Email");
    expect(claimSrc).toContain("claimSanctuaryOwnership");
    expect(claimSrc).toContain("verified email address");
  });
});
