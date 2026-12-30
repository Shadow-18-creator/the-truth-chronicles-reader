import { describe, expect, it } from "vitest";
import {
  isCharacterAssignedToSanctuary,
  toPublicCharacter,
  type CompiledCharacter,
} from "@/lib/character-store.server";
import { getSanctuaryAstralPalette } from "@/lib/sanctuary-astral-palettes";
import {
  DEFAULT_SANCTUARY_THEME_ID,
  isValidSanctuaryThemeId,
  normalizeSanctuaryThemeId,
} from "@/lib/sanctuary-themes";

describe("Persona Isolation & Theme Fallback Edge Cases", () => {
  it("fails closed when checking character sanctuary ownership across rooms", () => {
    const charAlpha = { room_id: "room-alpha", room_slug: "alpha" };
    const charUnscoped = { room_id: null, room_slug: undefined };

    expect(isCharacterAssignedToSanctuary(charAlpha, "alpha", "room-alpha")).toBe(true);
    expect(isCharacterAssignedToSanctuary(charAlpha, "beta", "room-beta")).toBe(false);
    expect(isCharacterAssignedToSanctuary(charUnscoped, "alpha", "room-alpha")).toBe(false);
    expect(isCharacterAssignedToSanctuary(charAlpha, undefined, undefined)).toBe(true);
  });

  it("strips private author notes and compiled system prompts from public persona projections", () => {
    const compiled: CompiledCharacter = {
      character_id: "darius",
      character_name: "Darius",
      raw_personality: "SECRET AUTHOR NOTE",
      event_context: "Inside the mirror hall",
      compiled_system_prompt: "SECRET SYSTEM PROMPT",
      deployment_status: "deployed",
      updated_at: "2026-12-30T00:00:00.000Z",
      room_slug: "the-boy-who-saw-the-truth",
      room_id: "room-1",
      avatar_url: "https://example.com/darius.png",
    };

    const pub = toPublicCharacter(compiled) as unknown as Record<string, unknown>;
    expect(pub.character_id).toBe("darius");
    expect(pub.avatar_url).toBe("https://example.com/darius.png");
    expect(pub.raw_personality).toBeUndefined();
    expect(pub.compiled_system_prompt).toBeUndefined();
    expect(pub.deployment_status).toBeUndefined();
  });

  it("rejects SQLi/XSS-shaped theme IDs and always falls back safely to obsidian-gold", () => {
    const badInputs = [
      "",
      "obsidian-gold; DROP TABLE rooms;--",
      "<script>alert(1)</script>",
      "../../etc/passwd",
      null,
      undefined,
    ];

    for (const bad of badInputs) {
      expect(isValidSanctuaryThemeId(bad)).toBe(false);
      expect(normalizeSanctuaryThemeId(bad)).toBe(DEFAULT_SANCTUARY_THEME_ID);
      expect(getSanctuaryAstralPalette(bad).base).toHaveLength(3);
    }
  });
});
