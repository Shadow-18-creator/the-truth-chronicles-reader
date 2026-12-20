import { describe, expect, it, vi } from "vitest";
import { requireCharacterAdministrator } from "@/lib/character-authorization";
import {
  getCompiledCharacter,
  isCharacterAssignedToSanctuary,
  listPublicCharactersAsync,
  saveCompiledCharacter,
  saveCompiledCharacterAsync,
  toPublicCharacter,
} from "@/lib/character-store.server";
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

  it("keeps room-owned persona access scoped to the matching sanctuary", () => {
    const persona = { room_id: "room-a", room_slug: "sanctuary-a" };
    expect(isCharacterAssignedToSanctuary(persona, "sanctuary-a", "room-a")).toBe(true);
    expect(isCharacterAssignedToSanctuary(persona, "sanctuary-b", "room-b")).toBe(false);
    expect(isCharacterAssignedToSanctuary({ room_id: null }, "sanctuary-a", "room-a")).toBe(
      false,
    );
  });

  it("throws explicitly when both character_personas and watcher_sources persistence fail", async () => {
    vi.doMock("@/integrations/supabase/client.server", () => ({
      supabaseAdmin: {
        from: (table: string) => {
          if (table === "rooms") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            };
          }
          if (table === "character_personas") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
              insert: async () => ({ error: { message: "permission denied" } }),
              upsert: async () => ({ error: { message: "permission denied" } }),
            };
          }
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
            insert: async () => ({ error: { message: "db error" } }),
          };
        },
      },
    }));

    await expect(
      saveCompiledCharacterAsync({
        character_id: "failing-test-char",
        character_name: "Test",
        raw_personality: "Calm",
        event_context: "Testing",
        compiled_system_prompt: "You are Test.",
        deployment_status: "deployed",
        updated_at: new Date().toISOString(),
      }),
    ).rejects.toThrow("Failed to persist character persona to Supabase");

    vi.doUnmock("@/integrations/supabase/client.server");
  });

  it("strips private raw_personality and compiled_system_prompt and excludes draft personas from public reads", async () => {
    saveCompiledCharacter({
      character_id: "public-hero-test",
      character_name: "Public Hero",
      raw_personality: "SECRET AUTHOR NOTE: hates mirrors",
      event_context: "Guarding the gate.",
      compiled_system_prompt: "SECRET SYSTEM PROMPT: never reveal X",
      deployment_status: "deployed",
      updated_at: new Date().toISOString(),
      room_slug: PRIMARY_ROOM_SLUG,
    });
    saveCompiledCharacter({
      character_id: "draft-villain-test",
      character_name: "Draft Villain",
      raw_personality: "SECRET PLOT TWIST",
      event_context: "Unpublished scene.",
      compiled_system_prompt: "SECRET DRAFT PROMPT",
      deployment_status: "draft",
      updated_at: new Date().toISOString(),
      room_slug: PRIMARY_ROOM_SLUG,
    });

    const projected = toPublicCharacter(getCompiledCharacter("public-hero-test")!);
    expect(projected).not.toHaveProperty("raw_personality");
    expect(projected).not.toHaveProperty("compiled_system_prompt");
    expect(projected.character_name).toBe("Public Hero");

    const publicList = await listPublicCharactersAsync(PRIMARY_ROOM_SLUG);
    const pub = publicList.find((c) => c.character_id === "public-hero-test");
    expect(pub).toBeDefined();
    expect(pub).not.toHaveProperty("raw_personality");
    expect(pub).not.toHaveProperty("compiled_system_prompt");

    const draft = publicList.find((c) => c.character_id === "draft-villain-test");
    expect(draft).toBeUndefined();
  });
});
