import {
  extractDraftMetrics,
  formatDraftMetricsBlock,
  rankHybridLoreSources,
  type HybridLoreSource,
} from "@/lib/ai-quality";

export type WatcherSwarmBrief = {
  continuityNotes: string;
  proseMetricsBlock: string;
  activeCharacters: string[];
  promptBlock: string;
  agentsRun: readonly ["ContinuityScoutAgent", "ProsePacingAgent", "CharacterFocusAgent"];
  durationMs: number;
};

/**
 * Lightweight, zero-extra-LLM Watcher pre-analysis swarm.
 * Runs 3 specialist agents concurrently before the single Watcher completion call
 * so authors receive sharper, multi-angle feedback without multiplying API latency or cost.
 */
export async function runWatcherSwarm(params: {
  draft?: string;
  query: string;
  loreSources?: readonly HybridLoreSource[];
  knownCharacters?: readonly string[];
}): Promise<WatcherSwarmBrief> {
  const start = performance.now();
  const draft = params.draft?.trim() ?? "";
  const combinedText = `${params.query}\n${draft}`.toLowerCase();

  const [continuityNotes, proseMetricsBlock, activeCharacters] = await Promise.all([
    // Agent 1: ContinuityScoutAgent — ranks most relevant & recent canon notes
    Promise.resolve().then(() => {
      if (!params.loreSources || params.loreSources.length === 0) return "";
      const hits = rankHybridLoreSources(params.loreSources, `${params.query}\n${draft}`, 4);
      if (hits.length === 0) return "";
      return hits.map((h) => `- [${h.title}] ${h.body.slice(0, 260)}`).join("\n");
    }),
    // Agent 2: ProsePacingAgent — fast local draft metrics
    Promise.resolve().then(() => {
      if (!draft) return "";
      return formatDraftMetricsBlock(extractDraftMetrics(draft));
    }),
    // Agent 3: CharacterFocusAgent — detects which known characters appear in the draft
    Promise.resolve().then(() => {
      const list = params.knownCharacters ?? [];
      if (!combinedText.trim() || list.length === 0) return [] as string[];
      return list.filter((name) => {
        const clean = name.trim().toLowerCase();
        return clean.length >= 2 && combinedText.includes(clean);
      });
    }),
  ]);

  const sections: string[] = [];
  if (proseMetricsBlock) sections.push(proseMetricsBlock);
  if (continuityNotes) sections.push(`# Continuity Scout Notes\n${continuityNotes}`);
  if (activeCharacters.length > 0) {
    sections.push(`# Active Characters Detected\n${activeCharacters.join(", ")}`);
  }

  return {
    continuityNotes,
    proseMetricsBlock,
    activeCharacters,
    promptBlock: sections.join("\n\n"),
    agentsRun: ["ContinuityScoutAgent", "ProsePacingAgent", "CharacterFocusAgent"],
    durationMs: Number((performance.now() - start).toFixed(2)),
  };
}
