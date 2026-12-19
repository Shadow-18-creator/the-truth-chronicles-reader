export type TranslationWriteAction = "insert" | "replace_unreviewed" | "preserve_reviewed";

/** Prevents generated translations from replacing author-reviewed editions. */
export function getTranslationWriteAction(reviewed: boolean | null): TranslationWriteAction {
  if (reviewed === null) return "insert";
  return reviewed ? "preserve_reviewed" : "replace_unreviewed";
}
