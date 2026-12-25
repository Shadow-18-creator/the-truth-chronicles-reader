import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SANCTUARY_THEME_ID,
  getSanctuaryTheme,
  isValidSanctuaryThemeId,
  normalizeSanctuaryThemeId,
  SANCTUARY_THEME_IDS,
  SANCTUARY_THEMES,
} from "@/lib/sanctuary-themes";

describe("Per-Sanctuary Swift-Mode UI Themes", () => {
  it("defines exactly 10 unique curated themes including dark, light, natural, and dreamy palettes", () => {
    expect(SANCTUARY_THEMES).toHaveLength(10);
    expect(SANCTUARY_THEME_IDS).toHaveLength(10);
    expect(new Set(SANCTUARY_THEMES.map((t) => t.id)).size).toBe(10);

    const lightThemes = SANCTUARY_THEMES.filter((t) => t.tone === "light");
    const darkThemes = SANCTUARY_THEMES.filter((t) => t.tone === "dark");
    expect(lightThemes.length).toBeGreaterThanOrEqual(2);
    expect(darkThemes.length).toBeGreaterThanOrEqual(5);
  });

  it("normalizes unknown or missing theme IDs safely back to obsidian-gold", () => {
    expect(DEFAULT_SANCTUARY_THEME_ID).toBe("obsidian-gold");
    expect(isValidSanctuaryThemeId("sunlit-parchment")).toBe(true);
    expect(isValidSanctuaryThemeId("invalid-theme")).toBe(false);
    expect(normalizeSanctuaryThemeId("lunar-dreamscape")).toBe("lunar-dreamscape");
    expect(normalizeSanctuaryThemeId("unknown")).toBe("obsidian-gold");
    expect(normalizeSanctuaryThemeId(null)).toBe("obsidian-gold");
    expect(getSanctuaryTheme("emerald-wilds").name).toBe("Emerald Wilds");
  });

  it("defines CSS custom-property blocks for all 10 themes in src/styles.css", () => {
    const css = fs.readFileSync(path.join(process.cwd(), "src", "styles.css"), "utf8");
    for (const id of SANCTUARY_THEME_IDS) {
      expect(css).toContain(`[data-sanctuary-theme="${id}"]`);
    }
  });
});
