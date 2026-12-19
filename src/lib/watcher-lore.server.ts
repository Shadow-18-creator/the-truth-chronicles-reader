export interface WatcherLoreSource {
  title: string;
  raw_text?: string | null;
  content?: string | null;
}

/**
 * Builds a retrieval query combining the author's question with key excerpts
 * from their active draft so vector and keyword lore search finds relevant canon.
 */
export function buildWatcherRetrievalQuery(lastUserMessage: string, draft?: string): string {
  const userPart = lastUserMessage.trim().slice(0, 1500);
  const draftPart = draft?.trim() ? draft.trim().slice(0, 2500) : "";
  if (!draftPart) return userPart;
  if (!userPart) return draftPart;
  return `${userPart}\n\nDraft excerpt:\n${draftPart}`;
}

/**
 * Lightweight keyword/entity fallback over watcher_sources when vector embeddings
 * are unavailable or return sparse results.
 */
export function searchWatcherLoreFallback(
  sources: readonly WatcherLoreSource[],
  queryText: string,
  maxItems = 5,
): string {
  const tokens = Array.from(
    new Set(
      queryText
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 4),
    ),
  );
  if (tokens.length === 0 || sources.length === 0) return "";

  const scored = sources
    .map((src) => {
      const body = (src.raw_text ?? src.content ?? "").trim();
      if (!body) return { title: src.title, body: "", score: 0 };
      const haystack = `${src.title}\n${body}`.toLowerCase();
      let score = 0;
      for (const token of tokens) {
        if (haystack.includes(token)) score += 1;
      }
      return { title: src.title, body, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxItems);

  return scored.map((item) => `[${item.title}]\n${item.body.slice(0, 1500)}`).join("\n\n");
}

export function buildWatcherTaskInstruction(
  mode: "chat" | "polish" | "consistency" | undefined,
  hasDraft: boolean,
): string {
  if (mode === "polish") {
    return (
      "# Task\n" +
      "You are the author's private writing partner. Step out of in-world riddles. " +
      "Rewrite the passage to improve prose, rhythm, clarity, and imagery while preserving the author's voice and canon. " +
      "Return the polished passage first, followed by a concise bullet list of key edits."
    );
  }
  if (mode === "consistency") {
    return (
      "# Task\n" +
      "You are the author's private continuity editor. Cross-check the draft against Additional Lore, Retrieved Knowledge, and Story Chapters. " +
      "List every contradiction, timeline/name/magic-rule inconsistency, or continuity gap as bullets with: (1) the exact draft quote, (2) the conflicting canon rule, and (3) a concrete fix. " +
      "If nothing conflicts, state that clearly and note any strong continuity callbacks."
    );
  }
  if (hasDraft) {
    return (
      "# Task\n" +
      "You are collaborating privately with the author while they write. Give direct, actionable, lore-grounded suggestions: " +
      "flag any continuity risks against the lore, suggest concrete scene/character improvements, and cite relevant canon details concisely."
    );
  }
  return (
    "# Task\n" +
    "Answer the author's question directly and concisely using Additional Lore, Retrieved Knowledge, and Story Chapters. " +
    "Highlight relevant canon facts and actionable writing ideas rather than vague riddles."
  );
}
