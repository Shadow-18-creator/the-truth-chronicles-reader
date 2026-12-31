import {
  buildSanctuaryLoreGraph,
  filterLoreGraphForReader,
  type ChapterInput,
  type CharacterInput,
  type LoreEdge,
  type LoreGraph,
} from "@/lib/lore-graph";

export type LoreSwarmReport = {
  graph: LoreGraph;
  hiddenNodeCount: number;
  discoveredCrossChapterLinks: number;
  agentsRun: readonly ["EntityExtractorAgent", "RelationLinkerAgent", "SpoilerGuardAgent"];
  durationMs: number;
};

/**
 * Lightweight, zero-LLM parallel Lore Mapping swarm:
 * 1. EntityExtractorAgent — builds base nodes from chapters, characters & starter canon
 * 2. RelationLinkerAgent — discovers cross-chapter entity mentions in titles & summaries
 * 3. SpoilerGuardAgent — strictly filters future nodes & dangling edges per reader progress
 *
 * Runs locally in milliseconds with bounded compute (no extra API or DB calls).
 */
export function runLoreMappingSwarm(params: {
  roomSlug: string;
  chapters: readonly ChapterInput[];
  characters: readonly CharacterInput[];
  completedChapters: ReadonlySet<number>;
  showAll?: boolean;
}): LoreSwarmReport {
  const start = performance.now();

  // Agent 1: EntityExtractorAgent
  const baseGraph = buildSanctuaryLoreGraph(params.roomSlug, params.chapters, params.characters);

  // Agent 2: RelationLinkerAgent (cross-chapter mention discovery)
  const extraEdges: LoreEdge[] = [];
  const existingEdgeKeys = new Set(baseGraph.edges.map((e) => `${e.from}->${e.to}`));
  const nonEventNodes = baseGraph.nodes
    .filter((n) => n.kind !== "event")
    .map((entity) => ({ entity, token: entity.label.toLowerCase().trim() }))
    .filter((entry) => entry.token.length >= 3);

  for (const ch of params.chapters) {
    const eventId = `event-ch-${ch.number}`;
    const haystack = `${ch.title} ${ch.summary ?? ""}`.toLowerCase();
    for (const { entity, token } of nonEventNodes) {
      if (!haystack.includes(token)) continue;
      const edgeKey = `${entity.id}->${eventId}`;
      if (existingEdgeKeys.has(edgeKey)) continue;
      existingEdgeKeys.add(edgeKey);
      extraEdges.push({
        id: `swarm-ref-${entity.id}-ch-${ch.number}`,
        from: entity.id,
        to: eventId,
        relation: "referenced in",
        revealChapter: Math.max(entity.revealChapter, ch.number),
      });
    }
  }

  const enrichedGraph: LoreGraph = {
    nodes: baseGraph.nodes,
    edges: [...baseGraph.edges, ...extraEdges],
  };

  // Agent 3: SpoilerGuardAgent
  const filtered = filterLoreGraphForReader(
    enrichedGraph,
    params.completedChapters,
    Boolean(params.showAll),
  );

  return {
    graph: filtered.visible,
    hiddenNodeCount: filtered.hiddenNodeCount,
    discoveredCrossChapterLinks: extraEdges.length,
    agentsRun: ["EntityExtractorAgent", "RelationLinkerAgent", "SpoilerGuardAgent"],
    durationMs: Number((performance.now() - start).toFixed(2)),
  };
}
