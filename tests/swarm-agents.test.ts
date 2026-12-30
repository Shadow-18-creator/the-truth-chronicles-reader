import { describe, expect, it } from "vitest";
import { runLoreMappingSwarm } from "@/lib/lore-swarm";
import { runWatcherSwarm } from "@/lib/watcher-swarm";

describe("Lightweight Parallel Swarm Agents (Lore & Watcher)", () => {
  it("runs all 3 Lore Mapping agents and discovers cross-chapter entity mentions fast", () => {
    const report = runLoreMappingSwarm({
      roomSlug: "the-boy-who-saw-the-truth",
      chapters: [
        {
          id: "c1",
          number: 1,
          slug: "ch-1",
          title: "The First Mirror",
          summary: "Darius enters the Archive of Mirrors.",
        },
        {
          id: "c2",
          number: 2,
          slug: "ch-2",
          title: "The Veiled Warning",
          summary: "Darius returns to the Archive of Mirrors holding The Veiled Journal.",
        },
      ],
      characters: [
        {
          character_id: "elena",
          character_name: "Elena",
          event_context: "Watcher of the outer gate.",
        },
      ],
      completedChapters: new Set([1, 2]),
      showAll: false,
    });

    expect(report.agentsRun).toEqual([
      "EntityExtractorAgent",
      "RelationLinkerAgent",
      "SpoilerGuardAgent",
    ]);
    expect(report.discoveredCrossChapterLinks).toBeGreaterThanOrEqual(2);
    expect(report.graph.edges.some((e) => e.relation === "referenced in")).toBe(true);
    expect(report.durationMs).toBeLessThan(100);
  });

  it("enforces spoiler locks inside SpoilerGuardAgent for unread chapters", () => {
    const report = runLoreMappingSwarm({
      roomSlug: "the-boy-who-saw-the-truth",
      chapters: [
        { id: "c1", number: 1, slug: "ch-1", title: "Opening", summary: "Darius wakes." },
        { id: "c2", number: 2, slug: "ch-2", title: "The Order", summary: "Order of the Veil." },
      ],
      characters: [],
      completedChapters: new Set([1]),
      showAll: false,
    });

    expect(report.hiddenNodeCount).toBeGreaterThan(0);
    expect(report.graph.nodes.some((n) => n.id === "event-ch-2")).toBe(false);
    expect(report.graph.nodes.some((n) => n.id === "faction-veil-keepers")).toBe(false);
  });

  it("runs all 3 Watcher pre-analysis agents concurrently with low latency", async () => {
    const brief = await runWatcherSwarm({
      query: "Does this draft stay consistent with the mirror lore?",
      draft:
        'Darius stepped quietly into the Archive. "Wait," Elena whispered. He felt very uneasy.',
      loreSources: [
        {
          title: "Archive Magic Rules",
          raw_text: "Mirrors inside the Archive reveal unspoken memory when touched.",
          updated_at: "2026-12-28T00:00:00.000Z",
        },
        {
          title: "Eastern Harbors",
          raw_text: "The eastern harbors export salt.",
          updated_at: "2026-01-01T00:00:00.000Z",
        },
      ],
      knownCharacters: ["Darius", "Elena", "Marcus"],
    });

    expect(brief.agentsRun).toEqual([
      "ContinuityScoutAgent",
      "ProsePacingAgent",
      "CharacterFocusAgent",
    ]);
    expect(brief.continuityNotes).toContain("Archive Magic Rules");
    expect(brief.continuityNotes).not.toContain("Eastern Harbors");
    expect(brief.proseMetricsBlock).toContain("# Draft Prose & Pacing Metrics");
    expect(brief.activeCharacters).toEqual(["Darius", "Elena"]);
    expect(brief.promptBlock).toContain("# Continuity Scout Notes");
    expect(brief.promptBlock).toContain("# Active Characters Detected");
    expect(brief.durationMs).toBeLessThan(150);
  });
});
