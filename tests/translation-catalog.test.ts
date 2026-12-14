import { describe, expect, it } from "vitest";
import { getTranslationLanguage, TRANSLATION_LANGUAGES } from "@/lib/translation-catalog";

describe("Multilingual translation catalog", () => {
  it("contains 22 supported languages with unique codes", () => {
    expect(TRANSLATION_LANGUAGES).toHaveLength(22);
    const codes = new Set(TRANSLATION_LANGUAGES.map((l) => l.code));
    expect(codes.size).toBe(TRANSLATION_LANGUAGES.length);
  });

  it("marks RTL languages correctly", () => {
    expect(getTranslationLanguage("ar")?.dir).toBe("rtl");
    expect(getTranslationLanguage("ur")?.dir).toBe("rtl");
    expect(getTranslationLanguage("hi")?.dir).toBeUndefined();
    expect(getTranslationLanguage("fr")?.dir).toBeUndefined();
  });

  it("returns undefined for unknown language codes", () => {
    expect(getTranslationLanguage("xx-unknown")).toBeUndefined();
  });
});
