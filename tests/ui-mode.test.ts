import { describe, expect, it } from "vitest";
import { detectRecommendedUiMode, normalizeUiMode } from "@/lib/ui-mode";

describe("Dual-Mode UI (Swift vs Astral)", () => {
  it("normalizes valid UI mode values and rejects invalid ones", () => {
    expect(normalizeUiMode("swift")).toBe("swift");
    expect(normalizeUiMode("astral")).toBe("astral");
    expect(normalizeUiMode("dark")).toBeNull();
    expect(normalizeUiMode(null)).toBeNull();
    expect(normalizeUiMode(undefined)).toBeNull();
  });

  it("recommends Swift Mode for reduced-motion or low-memory devices", () => {
    expect(detectRecommendedUiMode({ prefersReducedMotion: true, deviceMemoryGb: 16 })).toBe(
      "swift",
    );
    expect(detectRecommendedUiMode({ prefersReducedMotion: false, deviceMemoryGb: 4 })).toBe(
      "swift",
    );
    expect(detectRecommendedUiMode({ prefersReducedMotion: false, deviceMemoryGb: 2 })).toBe(
      "swift",
    );
  });

  it("recommends Astral Mode when motion is allowed and memory is sufficient", () => {
    expect(detectRecommendedUiMode({ prefersReducedMotion: false, deviceMemoryGb: 8 })).toBe(
      "astral",
    );
    expect(detectRecommendedUiMode({ prefersReducedMotion: false })).toBe("astral");
  });
});
