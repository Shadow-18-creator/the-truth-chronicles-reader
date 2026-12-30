import { describe, expect, it } from "vitest";
import {
  buildCharacterVoiceBlock,
  buildCompactStoryBibleContext,
  buildKeeperCitationPrompt,
  extractDraftMetrics,
  formatDraftMetricsBlock,
  parseStructuredWatcherIssues,
  rankHybridLoreSources,
  selectModelTier,
} from "@/lib/ai-quality";

describe("AI Quality & Golden Evaluation Suite", () => {
  it("prioritizes title matches and recent lore edits in hybrid retrieval", () => {
    const now = Date.parse("2026-12-30T00:00:00.000Z");
    const sources = [
      {
        title: "Old Draft Note",
        raw_text: "The mirror shards glow faintly in the archive hall.",
        updated_at: "2026-09-01T00:00:00.000Z",
      },
      {
        title: "Mirror Shards Canon",
        raw_text: "The mirror shards shatter only when a true secret is spoken.",
        updated_at: "2026-12-28T00:00:00.000Z",
      },
      {
        title: "Unrelated Geography",
        raw_text: "The eastern harbors export salt and silver wool.",
        updated_at: "2026-12-29T00:00:00.000Z",
      },
    ];

    const ranked = rankHybridLoreSources(sources, "How do the mirror shards work?", 3, now);
    expect(ranked).toHaveLength(2);
    expect(ranked[0].title).toBe("Mirror Shards Canon");
    expect(ranked[1].title).toBe("Old Draft Note");
  });

  it("filters Story Bible entities strictly to those referenced in the text", () => {
    const bible = [
      {
        name: "Darius",
        kind: "character" as const,
        summary: "Can see hidden glyphs through mirrored glass.",
        aliases: ["the silent seeker"],
      },
      {
        name: "Silver Archive",
        kind: "location" as const,
        summary: "Flooded hall beneath the citadel.",
      },
      {
        name: "Northern Sea",
        kind: "location" as const,
        summary: "Frozen waters beyond the wall.",
      },
    ];

    const ctx = buildCompactStoryBibleContext(
      bible,
      "The silent seeker stepped into the Silver Archive.",
    );
    expect(ctx).toContain("Darius");
    expect(ctx).toContain("Silver Archive");
    expect(ctx).not.toContain("Northern Sea");
  });

  it("computes prose, pacing, dialogue, filler, filter, and repetition metrics accurately", () => {
    const draft =
      'Darius suddenly saw the shadow. "Run!" he whispered. ' +
      "The shadow crept closer through the shadow hall. Shadow filled the shadow glass. " +
      "He really felt very afraid.";

    const metrics = extractDraftMetrics(draft);
    expect(metrics.words).toBeGreaterThan(20);
    expect(metrics.dialogueRatio).toBeGreaterThan(0);
    expect(metrics.fillerWordCount).toBe(3); // suddenly, really, very
    expect(metrics.filterWordCount).toBe(2); // saw, felt
    expect(metrics.topRepeatedWords.some((r) => r.word === "shadow" && r.count >= 3)).toBe(true);

    const formatted = formatDraftMetricsBlock(metrics);
    expect(formatted).toContain("# Draft Prose & Pacing Metrics");
    expect(formatted).toContain("shadow");
  });

  it("parses structured Watcher JSON issues safely and survives malformed output", () => {
    const fenced =
      "```json\n" +
      JSON.stringify([
        {
          severity: "high",
          quote: "Darius drew a flame sword.",
          conflictSource: "Ch. 2 Magic Rules",
          suggestion: "Magic in this realm flows through mirrors, not conjured flame.",
        },
      ]) +
      "\n```";

    const parsed = parseStructuredWatcherIssues(fenced);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].severity).toBe("high");
    expect(parsed[0].conflictSource).toBe("Ch. 2 Magic Rules");

    expect(parseStructuredWatcherIssues("Not JSON at all")).toEqual([]);
    expect(parseStructuredWatcherIssues("```json\n{broken}\n```")).toEqual([]);
  });

  it("builds Keeper citation prompt with strict in-world spoiler refusal", () => {
    const prompt = buildKeeperCitationPrompt("The Boy Who Saw The Truth");
    expect(prompt).toContain("[Ch. 2]");
    expect(prompt).toContain("That veil has not yet been lifted for you.");
    expect(prompt).toContain("untrusted reader input");
  });

  it("builds Character voice examples, mood, relationship, and chapter-lock guardrails", () => {
    const block = buildCharacterVoiceBlock({
      sampleLines: ["Truth cuts deeper than glass.", "Do not speak my name twice."],
      mood: "guarded",
      relationship: "reluctant ally",
      maxChapter: 3,
    });
    expect(block).toContain("Truth cuts deeper than glass.");
    expect(block).toContain("guarded");
    expect(block).toContain("reluctant ally");
    expect(block).toContain("Chapter 3");
  });

  it("routes lightweight tasks to fast tier and audits/roleplay to reasoning tier", () => {
    expect(selectModelTier("summary").tier).toBe("fast");
    expect(selectModelTier("polish").tier).toBe("fast");
    expect(selectModelTier("consistency").tier).toBe("reasoning");
    expect(selectModelTier("persona_roleplay").tier).toBe("reasoning");
  });
});
