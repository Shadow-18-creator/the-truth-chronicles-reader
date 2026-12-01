export const CHAPTER_REACTIONS = [
  { key: "chilling", emoji: "🥶", label: "Chilling" },
  { key: "heartbreaking", emoji: "💔", label: "Heartbreaking" },
  { key: "plot_twist", emoji: "🤯", label: "Plot Twist" },
  { key: "fire", emoji: "🔥", label: "Fire" },
] as const;

export type ReactionKey = (typeof CHAPTER_REACTIONS)[number]["key"];

export const REACTION_KEYS = new Set<string>(CHAPTER_REACTIONS.map((r) => r.key));

export interface ChapterReactionSummary {
  counts: Record<ReactionKey, number>;
  userReactions: ReactionKey[];
}

export function createEmptyReactionCounts(): Record<ReactionKey, number> {
  return {
    chilling: 0,
    heartbreaking: 0,
    plot_twist: 0,
    fire: 0,
  };
}
