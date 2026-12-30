import { describe, expect, it } from "vitest";
import {
  buildSanctuaryLoreGraph,
  computeLoreLayout,
  filterLoreGraphForReader,
} from "@/lib/lore-graph";

describe("Interactive Lore Graph & Timeline Engine", () => {
  it("builds a connected graph from published chapters, characters, and primary canon", () => {
    const graph = buildSanctuaryLoreGraph(
      "the-boy-who-saw-the-truth",
      [
        { id: "c1", number: 1, slug: "ch-1", title: "The First Mirror", summary: "Darius wakes." },
        { id: "c2", number: 2, slug: "ch-2", title: "The Seal", summary: "The Order appears." },
      ],
      [
        {
          character_id: "darius",
          character_name: "Darius",
          event_context: "Sees hidden glyphs.",
        },
      ],
    );

    expect(graph.nodes.some((n) => n.id === "event-ch-1")).toBe(true);
    expect(graph.nodes.some((n) => n.id === "event-ch-2")).toBe(true);
    expect(graph.nodes.some((n) => n.id === "relic-veiled-journal")).toBe(true);
    expect(graph.nodes.some((n) => n.id === "faction-veil-keepers")).toBe(true);
    expect(graph.edges.length).toBeGreaterThanOrEqual(5);
  });

  it("hides future nodes and dangling edges when spoiler filtering is active", () => {
    const graph = buildSanctuaryLoreGraph(
      "the-boy-who-saw-the-truth",
      [
        { id: "c1", number: 1, slug: "ch-1", title: "The First Mirror" },
        { id: "c2", number: 2, slug: "ch-2", title: "The Seal" },
      ],
      [],
    );

    const reader = filterLoreGraphForReader(graph, new Set([1]), false);
    expect(reader.visible.nodes.some((n) => n.id === "faction-veil-keepers")).toBe(false);
    expect(reader.visible.nodes.some((n) => n.id === "event-ch-2")).toBe(false);
    expect(reader.hiddenNodeCount).toBeGreaterThan(0);

    for (const edge of reader.visible.edges) {
      expect(reader.visible.nodes.some((n) => n.id === edge.from)).toBe(true);
      expect(reader.visible.nodes.some((n) => n.id === edge.to)).toBe(true);
    }

    const admin = filterLoreGraphForReader(graph, new Set([1]), true);
    expect(admin.hiddenNodeCount).toBe(0);
    expect(admin.visible.nodes.length).toBe(graph.nodes.length);
  });

  it("computes deterministic coordinates inside the SVG viewport bounds", () => {
    const nodes = [
      { id: "a", label: "A", kind: "character" as const, summary: "a", revealChapter: 1 },
      { id: "b", label: "B", kind: "location" as const, summary: "b", revealChapter: 1 },
      { id: "c", label: "C", kind: "relic" as const, summary: "c", revealChapter: 1 },
    ];
    const positioned = computeLoreLayout(nodes, 760, 460);
    expect(positioned).toHaveLength(3);
    for (const p of positioned) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(760);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(460);
    }
    expect(computeLoreLayout([])).toEqual([]);
  });
});
