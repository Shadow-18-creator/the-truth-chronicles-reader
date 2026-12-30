export type LoreNodeKind = "character" | "faction" | "location" | "relic" | "event";

export type LoreNode = {
  id: string;
  label: string;
  kind: LoreNodeKind;
  summary: string;
  revealChapter: number;
};

export type LoreEdge = {
  id: string;
  from: string;
  to: string;
  relation: string;
  revealChapter: number;
};

export type LoreGraph = {
  nodes: LoreNode[];
  edges: LoreEdge[];
};

export type PositionedLoreNode = LoreNode & {
  x: number;
  y: number;
};

export const LORE_KIND_META: Record<LoreNodeKind, { label: string; badgeClass: string }> = {
  character: {
    label: "Character",
    badgeClass: "border-amber-400/50 text-amber-300 bg-amber-500/10",
  },
  location: {
    label: "Location",
    badgeClass: "border-sky-400/50 text-sky-300 bg-sky-500/10",
  },
  relic: {
    label: "Relic",
    badgeClass: "border-purple-400/50 text-purple-300 bg-purple-500/10",
  },
  faction: {
    label: "Faction",
    badgeClass: "border-emerald-400/50 text-emerald-300 bg-emerald-500/10",
  },
  event: {
    label: "Event",
    badgeClass: "border-rose-400/50 text-rose-300 bg-rose-500/10",
  },
};

export type ChapterInput = {
  id: string;
  number: number;
  title: string;
  slug: string;
  summary?: string | null;
};

export type CharacterInput = {
  character_id: string;
  character_name: string;
  event_context?: string | null;
};

/**
 * Filters a sanctuary Lore Graph strictly by chapters a reader has completed.
 * Admins/owners can pass `showAll = true` to inspect full canon.
 */
export function filterLoreGraphForReader(
  graph: LoreGraph,
  completedChapters: ReadonlySet<number>,
  showAll = false,
): { visible: LoreGraph; hiddenNodeCount: number } {
  if (showAll) {
    return { visible: graph, hiddenNodeCount: 0 };
  }

  const maxVisible = (revealChapter: number) =>
    revealChapter <= 0 || completedChapters.has(revealChapter);

  const nodes = graph.nodes.filter((n) => maxVisible(n.revealChapter));
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = graph.edges.filter(
    (e) => maxVisible(e.revealChapter) && nodeIds.has(e.from) && nodeIds.has(e.to),
  );

  return {
    visible: { nodes, edges },
    hiddenNodeCount: graph.nodes.length - nodes.length,
  };
}

/**
 * Builds a live Lore Graph from a sanctuary's published chapters and deployed characters.
 * Adds canonical starter nodes for the flagship sanctuary so the graph is rich immediately.
 */
export function buildSanctuaryLoreGraph(
  roomSlug: string,
  chapters: readonly ChapterInput[],
  characters: readonly CharacterInput[],
): LoreGraph {
  const nodes: LoreNode[] = [];
  const edges: LoreEdge[] = [];
  const seen = new Set<string>();

  const addNode = (node: LoreNode) => {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    nodes.push(node);
  };

  const sortedChapters = [...chapters].sort((a, b) => a.number - b.number);
  let prevEventId: string | null = null;
  for (const ch of sortedChapters) {
    const eventId = `event-ch-${ch.number}`;
    addNode({
      id: eventId,
      label: `Ch. ${ch.number}: ${ch.title}`,
      kind: "event",
      summary: ch.summary?.trim() || "A turning point recorded in the sanctuary archive.",
      revealChapter: ch.number,
    });
    if (prevEventId) {
      edges.push({
        id: `edge-${prevEventId}-${eventId}`,
        from: prevEventId,
        to: eventId,
        relation: "leads to",
        revealChapter: ch.number,
      });
    }
    prevEventId = eventId;
  }

  for (const ch of characters) {
    const charId = `char-${ch.character_id}`;
    addNode({
      id: charId,
      label: ch.character_name,
      kind: "character",
      summary: ch.event_context?.trim() || "A figure bound to the sanctuary chronicle.",
      revealChapter: 1,
    });
    if (sortedChapters.length > 0) {
      edges.push({
        id: `edge-${charId}-event-ch-${sortedChapters[0].number}`,
        from: charId,
        to: `event-ch-${sortedChapters[0].number}`,
        relation: "appears in",
        revealChapter: sortedChapters[0].number,
      });
    }
  }

  // Enrich the primary sanctuary with foundational world-building nodes & links.
  if (roomSlug === "the-boy-who-saw-the-truth") {
    addNode({
      id: "char-darius",
      label: "Darius",
      kind: "character",
      summary: "The boy who sees hidden glyphs beneath the veil of appearances.",
      revealChapter: 1,
    });
    addNode({
      id: "loc-mirror-archive",
      label: "Archive of Mirrors",
      kind: "location",
      summary: "A silent vaulted chamber lined with reflective obsidian glass and sealed records.",
      revealChapter: 1,
    });
    addNode({
      id: "relic-veiled-journal",
      label: "The Veiled Journal",
      kind: "relic",
      summary: "A childhood notebook inscribed with glyphs its owner does not remember carving.",
      revealChapter: 1,
    });
    addNode({
      id: "faction-veil-keepers",
      label: "Order of the Veil",
      kind: "faction",
      summary: "Custodians who decide which truths remain hidden and which may be witnessed.",
      revealChapter: 2,
    });

    edges.push(
      {
        id: "edge-darius-journal",
        from: "char-darius",
        to: "relic-veiled-journal",
        relation: "holds",
        revealChapter: 1,
      },
      {
        id: "edge-darius-archive",
        from: "char-darius",
        to: "loc-mirror-archive",
        relation: "enters",
        revealChapter: 1,
      },
      {
        id: "edge-archive-order",
        from: "loc-mirror-archive",
        to: "faction-veil-keepers",
        relation: "guarded by",
        revealChapter: 2,
      },
      {
        id: "edge-order-journal",
        from: "faction-veil-keepers",
        to: "relic-veiled-journal",
        relation: "seeks",
        revealChapter: 2,
      },
    );
  }

  return { nodes, edges };
}

/** Deterministic radial layout inside an SVG viewport so nodes remain cleanly spaced. */
export function computeLoreLayout(
  nodes: readonly LoreNode[],
  width = 760,
  height = 460,
): PositionedLoreNode[] {
  if (nodes.length === 0) return [];
  const cx = width / 2;
  const cy = height / 2;
  const rx = Math.max(120, width / 2 - 95);
  const ry = Math.max(95, height / 2 - 75);

  if (nodes.length === 1) {
    return [{ ...nodes[0], x: cx, y: cy }];
  }

  return nodes.map((node, i) => {
    const angle = (i / nodes.length) * Math.PI * 2 - Math.PI / 2;
    const ringFactor = i % 2 === 0 ? 1 : 0.72;
    return {
      ...node,
      x: Math.round(cx + Math.cos(angle) * rx * ringFactor),
      y: Math.round(cy + Math.sin(angle) * ry * ringFactor),
    };
  });
}
