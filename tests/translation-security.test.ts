import { describe, expect, it } from "vitest";
import { getTranslationWriteAction } from "@/lib/translation-security";

describe("translation persistence boundary", () => {
  it("inserts only when no translation exists", () => {
    expect(getTranslationWriteAction(null)).toBe("insert");
  });

  it("does not let ordinary readers replace an existing translation", () => {
    expect(getTranslationWriteAction(false)).toBe("preserve_unreviewed");
  });

  it("allows an administrator to regenerate an unreviewed translation", () => {
    expect(getTranslationWriteAction(false, true)).toBe("replace_unreviewed");
  });

  it("preserves author-reviewed translations", () => {
    expect(getTranslationWriteAction(true)).toBe("preserve_reviewed");
    expect(getTranslationWriteAction(true, true)).toBe("preserve_reviewed");
  });
});
