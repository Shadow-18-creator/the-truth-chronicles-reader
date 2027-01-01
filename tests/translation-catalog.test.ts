import { describe, expect, it } from "vitest";
import {
  filterTranslationLanguages,
  getTranslationLanguage,
  TRANSLATION_LANGUAGES,
} from "@/lib/translation-catalog";

describe("Multilingual translation catalog", () => {
  it("contains 100+ supported languages with unique codes", () => {
    expect(TRANSLATION_LANGUAGES.length).toBeGreaterThanOrEqual(100);
    const codes = new Set(TRANSLATION_LANGUAGES.map((l) => l.code));
    expect(codes.size).toBe(TRANSLATION_LANGUAGES.length);
  });

  it("marks RTL languages correctly", () => {
    for (const code of ["ar", "ur", "he", "fa", "ps", "sd", "ks", "dv", "ug", "yi", "ckb"]) {
      expect(getTranslationLanguage(code)?.dir).toBe("rtl");
    }
    expect(getTranslationLanguage("hi")?.dir).toBeUndefined();
    expect(getTranslationLanguage("fr")?.dir).toBeUndefined();
  });

  it("filters languages by English name, native name, code, and group", () => {
    expect(filterTranslationLanguages("").length).toBe(TRANSLATION_LANGUAGES.length);
    expect(filterTranslationLanguages("hindi").some((l) => l.code === "hi")).toBe(true);
    expect(filterTranslationLanguages("日本語").some((l) => l.code === "ja")).toBe(true);
    expect(filterTranslationLanguages("pt-BR").some((l) => l.code === "pt-BR")).toBe(true);
    expect(filterTranslationLanguages("african").every((l) => l.group === "African")).toBe(true);
    expect(filterTranslationLanguages("no-such-lang-xyz")).toEqual([]);
  });

  it("returns undefined for unknown language codes", () => {
    expect(getTranslationLanguage("xx-unknown")).toBeUndefined();
  });
});
