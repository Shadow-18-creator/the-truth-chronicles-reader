import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import {
  isValidSanctuarySlug,
  normalizeSanctuarySlug,
  SANCTUARY_SLUG_REGEX,
} from "../src/lib/slug";

const root = resolve(__dirname, "..");

describe("sanctuary slug normalization & validation", () => {
  it("normalizes mixed-case manual slugs like The-Pendant-by-Lost-Child", () => {
    expect(normalizeSanctuarySlug("The-Pendant-by-Lost-Child")).toBe("the-pendant-by-lost-child");
    expect(normalizeSanctuarySlug("  ---My_Epic!! Story 2---  ")).toBe("my-epic-story-2");
    expect(normalizeSanctuarySlug("Chronicles: Veil & Shadow")).toBe("chronicles-veil-shadow");
  });

  it("validates strict slug constraints", () => {
    expect(isValidSanctuarySlug("the-pendant-by-lost-child")).toBe(true);
    expect(isValidSanctuarySlug("a")).toBe(false);
    expect(isValidSanctuarySlug("The-Pendant-by-Lost-Child")).toBe(false);
    expect(isValidSanctuarySlug("-leading")).toBe(false);
    expect(isValidSanctuarySlug("trailing-")).toBe(false);
    expect(isValidSanctuarySlug("double--dash")).toBe(false);
    expect(isValidSanctuarySlug("a".repeat(81))).toBe(false);
  });

  it("transforms and accepts uppercase manual slugs via Zod pipeline", () => {
    const schema = z
      .string()
      .transform(normalizeSanctuarySlug)
      .pipe(z.string().min(2).max(80).regex(SANCTUARY_SLUG_REGEX));

    expect(schema.parse("The-Pendant-by-Lost-Child")).toBe("the-pendant-by-lost-child");
    expect(() => schema.parse("!!!")).toThrow();
    expect(() => schema.parse("a")).toThrow();
  });
});

describe("sanctuary creation security & error-handling regressions", () => {
  it("does not mask all DB errors as duplicate slugs in createRoomForAuthor", () => {
    const src = readFileSync(resolve(root, "src/lib/room-setup.functions.ts"), "utf8");
    expect(src).toContain('error.code === "23505"');
    expect(src).toContain("isMissingRoomsOrThemeError(error.message)");
    expect(src).toContain("normalizeSanctuarySlug");
    expect(src).not.toContain('throw new Error("Could not create sanctuary. That slug may already be in use.")');
  });

  it("normalizes manual slugs in both create-sanctuary and super-admin routes", () => {
    const createSrc = readFileSync(resolve(root, "src/routes/create-sanctuary.tsx"), "utf8");
    const adminSrc = readFileSync(resolve(root, "src/routes/super-admin.tsx"), "utf8");

    expect(createSrc).toContain("normalizeSanctuarySlug(slug || title)");
    expect(adminSrc).toContain("normalizeSanctuarySlug(slug || title)");
    expect(adminSrc).toContain('status: "draft"');
  });

  it("removes author_id filter after canManageSanctuary in room-integration updates", () => {
    const src = readFileSync(resolve(root, "src/lib/room-integration.functions.ts"), "utf8");
    expect(src).not.toContain('.eq("author_id", context.userId)');
    expect(src).toContain("publishedRoom");
    expect(src).toContain("unpublishedRoom");
  });

  it("includes RLS privilege escalation trigger migration and vault URL/key checks", () => {
    const migration = readFileSync(
      resolve(root, "supabase/migrations/20270101000000_harden_rooms_update_rls.sql"),
      "utf8",
    );
    expect(migration).toContain("prevent_author_room_privilege_escalation");
    expect(migration).toContain("rooms_prevent_privilege_escalation");

    const vaultSrc = readFileSync(resolve(root, "src/lib/room-vault.functions.ts"), "utf8");
    expect(vaultSrc).toContain('.endsWith(".supabase.co")');
    expect(vaultSrc).toContain('pubKey.startsWith("sb_secret_")');
    expect(vaultSrc).toContain('srvKey.startsWith("sb_publishable_")');

    const provSrc = readFileSync(resolve(root, "src/lib/room-provisioning.server.ts"), "utf8");
    expect(provSrc).toContain("wroteNewIntegration");
  });
});
