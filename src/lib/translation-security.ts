export type TranslationWriteAction =
  | "insert"
  | "replace_unreviewed"
  | "preserve_unreviewed"
  | "preserve_reviewed";

/** Allows shared automatic writes only for new translations or admin regeneration. */
export function getTranslationWriteAction(
  reviewed: boolean | null,
  isAdmin = false,
): TranslationWriteAction {
  if (reviewed === null) return "insert";
  if (reviewed) return "preserve_reviewed";
  return isAdmin ? "replace_unreviewed" : "preserve_unreviewed";
}
