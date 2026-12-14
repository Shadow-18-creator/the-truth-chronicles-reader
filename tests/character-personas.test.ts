import { describe, expect, it } from "vitest";
import { requireCharacterAdministrator } from "@/lib/character-authorization";
import { getCompiledCharacter, saveCompiledCharacter } from "@/lib/character-store.server";
import { PRIMARY_ROOM_FALLBACK, PRIMARY_ROOM_SLUG } from "@/lib/rooms";

describe("Character Personas & Primary Sanctuary Fallback", () => {
  it("enforces administrator authorization before compiling personas", async () => {
    await expect(requireCharacterAdministrator("", async () => true)).rejects.toThrow(
      "Forbidden: author access only.",
    );

    await expect(requireCharacterAdministrator("user-1", async () => false)).rejects.toThrow(
      "Forbidden: author access only.",
    );

    await expect(
      requireCharacterAdministrator("admin-1", async () => true),
    ).resolves.toBeUndefined();
  });

  it("provides default Darius persona and saves new compiled personas", () => {
    const darius = getCompiledCharacter("darius");
    expect(darius).toBeDefined();
    expect(darius?.character_name).toContain("Darius");

    saveCompiledCharacter({
      character_id: "elena-test",
      character_name: "Elena — The Weaver of Glyphs",
      raw_personality: "Curious and sharp.",
      event_context: "Inside the archive.",
      compiled_system_prompt: "You are Elena, the Weaver of Glyphs.",
      deployment_status: "deployed",
      updated_at: new Date().toISOString(),
      room_slug: PRIMARY_ROOM_SLUG,
    });

    const saved = getCompiledCharacter("elena-test");
    expect(saved?.character_name).toBe("Elena — The Weaver of Glyphs");
    expect(saved?.room_slug).toBe(PRIMARY_ROOM_SLUG);
  });

  it("exposes primary sanctuary fallback metadata", () => {
    expect(PRIMARY_ROOM_FALLBACK.slug).toBe(PRIMARY_ROOM_SLUG);
    expect(PRIMARY_ROOM_FALLBACK.status).toBe("published");
    expect(PRIMARY_ROOM_FALLBACK.title).toBe("The Boy Who Saw The Truth");
  });
});
