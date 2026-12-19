import { describe, expect, it } from "vitest";
import { getTranslationWriteAction } from "@/lib/translation-security";

describe("translation persistence boundary", () => {
  it("inserts only when no translation exists", () => {
    expect(getTranslationWriteAction(null)).toBe("insert");
  });

  it("allows regenerating an unreviewed translation", () => {
    expect(getTranslationWriteAction(false)).toBe("replace_unreviewed");
  });

  it("preserves author-reviewed translations", () => {
    expect(getTranslationWriteAction(true)).toBe("preserve_reviewed");
  });
});
