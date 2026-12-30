import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Compass, Eye, EyeOff, GitBranch, Lock, Network, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { getAvailableCharacters } from "@/lib/character.functions";
import { computeLoreLayout, LORE_KIND_META, type LoreNodeKind } from "@/lib/lore-graph";
import { runLoreMappingSwarm } from "@/lib/lore-swarm";
import { getRoomChapters } from "@/lib/room-data.functions";
import { fetchRoomBySlug } from "@/lib/rooms";

export const Route = createFileRoute("/sanctuary/$roomSlug/lore")({
  component: SanctuaryLorePage,
});

const FILTER_KINDS: readonly ("all" | LoreNodeKind)[] = [
  "all",
  "character",
  "location",
  "relic",
  "faction",
  "event",
];

function SanctuaryLorePage() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/lore" });
  const { user, isSuperAdmin } = useAuth();
  const fetchChapters = useServerFn(getRoomChapters);
  const fetchCharacters = useServerFn(getAvailableCharacters);

  const [view, setView] = useState<"graph" | "timeline">("graph");
  const [kindFilter, setKindFilter] = useState<"all" | LoreNodeKind>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [authorMode, setAuthorMode] = useState(false);

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: chapters = [] } = useQuery({
    queryKey: ["sanctuary-chapters", roomSlug],
    queryFn: () => fetchChapters({ data: { roomSlug } }),
  });

  const { data: characters = [] } = useQuery({
    queryKey: ["sanctuary-characters", roomSlug],
    queryFn: () => fetchCharacters({ data: { roomSlug } }),
  });

  const canRevealAll = Boolean(user && (isSuperAdmin || room?.author_id === user.id));

  // Default to revealing all published chapters on the visual timeline/graph;
  // authorMode overrides reveal locks for draft/future canon.
  const publishedChapterNumbers = useMemo(
    () => new Set(chapters.map((c) => c.number).concat([1])),
    [chapters],
  );

  const swarmReport = useMemo(
    () =>
      runLoreMappingSwarm({
        roomSlug,
        chapters,
        characters,
        completedChapters: publishedChapterNumbers,
        showAll: canRevealAll && authorMode,
      }),
    [roomSlug, chapters, characters, publishedChapterNumbers, canRevealAll, authorMode],
  );
  const spoilerSafeGraph = swarmReport.graph;
  const hiddenNodeCount = swarmReport.hiddenNodeCount;

  const filteredNodes = useMemo(
    () =>
      kindFilter === "all"
        ? spoilerSafeGraph.nodes
        : spoilerSafeGraph.nodes.filter((n) => n.kind === kindFilter),
    [spoilerSafeGraph.nodes, kindFilter],
  );

  const filteredNodeIds = useMemo(() => new Set(filteredNodes.map((n) => n.id)), [filteredNodes]);

  const filteredEdges = useMemo(
    () =>
      spoilerSafeGraph.edges.filter(
        (e) => filteredNodeIds.has(e.from) && filteredNodeIds.has(e.to),
      ),
    [spoilerSafeGraph.edges, filteredNodeIds],
  );

  const positioned = useMemo(() => computeLoreLayout(filteredNodes, 760, 460), [filteredNodes]);
  const posById = useMemo(() => new Map(positioned.map((n) => [n.id, n])), [positioned]);

  const activeNode = filteredNodes.find((n) => n.id === selectedId) ?? filteredNodes[0] ?? null;

  const activeConnections = useMemo(() => {
    if (!activeNode) return [];
    return spoilerSafeGraph.edges
      .filter((e) => e.from === activeNode.id || e.to === activeNode.id)
      .map((e) => {
        const otherId = e.from === activeNode.id ? e.to : e.from;
        const other = spoilerSafeGraph.nodes.find((n) => n.id === otherId);
        return other ? { edge: e, other, outgoing: e.from === activeNode.id } : null;
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [activeNode, spoilerSafeGraph]);

  const timelineNodes = useMemo(
    () =>
      [...spoilerSafeGraph.nodes].sort(
        (a, b) => a.revealChapter - b.revealChapter || a.label.localeCompare(b.label),
      ),
    [spoilerSafeGraph.nodes],
  );

  if (!room) return null;

  return (
    <div className="container mx-auto px-4 py-12 max-w-6xl space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border/40 pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-primary/40 text-primary text-[11px]">
              {room.title}
            </Badge>
            {hiddenNodeCount > 0 && !(canRevealAll && authorMode) && (
              <Badge
                variant="outline"
                className="border-border/60 text-muted-foreground text-[11px]"
              >
                <Lock className="h-3 w-3 mr-1" /> {hiddenNodeCount} veiled for spoilers
              </Badge>
            )}
          </div>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-glow flex items-center gap-2.5">
            <Compass className="h-7 w-7 text-primary" /> Lore Graph &amp; Timeline
          </h1>
          <p className="text-sm text-muted-foreground">
            Explore characters, places, relics, factions, and events linked across this sanctuary.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={view === "graph" ? "default" : "outline"}
            onClick={() => setView("graph")}
            className={view === "graph" ? "bg-gold-gradient text-gold-foreground" : ""}
          >
            <Network className="h-3.5 w-3.5 mr-1.5" /> Graph
          </Button>
          <Button
            size="sm"
            variant={view === "timeline" ? "default" : "outline"}
            onClick={() => setView("timeline")}
            className={view === "timeline" ? "bg-gold-gradient text-gold-foreground" : ""}
          >
            <GitBranch className="h-3.5 w-3.5 mr-1.5" /> Timeline
          </Button>
          {canRevealAll && (
            <Button
              size="sm"
              variant={authorMode ? "default" : "outline"}
              onClick={() => setAuthorMode((v) => !v)}
              className="text-xs"
            >
              {authorMode ? (
                <>
                  <Eye className="h-3.5 w-3.5 mr-1.5" /> Full Canon
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5 mr-1.5" /> Reader View
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Entity Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {FILTER_KINDS.map((kind) => (
          <Button
            key={kind}
            size="sm"
            variant={kindFilter === kind ? "default" : "outline"}
            onClick={() => setKindFilter(kind)}
            className="h-7 px-3 text-xs capitalize rounded-full"
          >
            {kind === "all" ? "All Entities" : LORE_KIND_META[kind].label}
          </Button>
        ))}
      </div>

      {view === "graph" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Interactive SVG Graph */}
          <div className="lg:col-span-2 rounded-2xl border border-border/50 bg-card/50 p-2 sm:p-3 overflow-x-auto">
            {positioned.length === 0 ? (
              <div className="py-24 text-center text-sm text-muted-foreground">
                No lore entities match this filter yet.
              </div>
            ) : (
              <svg
                viewBox="0 0 760 460"
                className="w-full min-w-[320px] h-auto select-none"
                role="img"
                aria-label="Interactive sanctuary lore graph"
              >
                {/* Edges */}
                {filteredEdges.map((edge) => {
                  const a = posById.get(edge.from);
                  const b = posById.get(edge.to);
                  if (!a || !b) return null;
                  const highlighted =
                    activeNode && (edge.from === activeNode.id || edge.to === activeNode.id);
                  const mx = (a.x + b.x) / 2;
                  const my = (a.y + b.y) / 2;
                  return (
                    <g key={edge.id}>
                      <line
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="currentColor"
                        strokeOpacity={highlighted ? 0.85 : 0.22}
                        strokeWidth={highlighted ? 2.2 : 1.2}
                        className={highlighted ? "text-primary" : "text-muted-foreground"}
                      />
                      {highlighted && (
                        <text
                          x={mx}
                          y={my - 6}
                          textAnchor="middle"
                          fontSize="10"
                          className="fill-primary font-sans"
                        >
                          {edge.relation}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Nodes */}
                {positioned.map((node) => {
                  const isActive = activeNode?.id === node.id;
                  const isNeighbor = activeConnections.some((c) => c.other.id === node.id);
                  const dimmed = Boolean(activeNode && !isActive && !isNeighbor);
                  return (
                    <g
                      key={node.id}
                      onClick={() => setSelectedId(node.id)}
                      className="cursor-pointer transition-opacity"
                      opacity={dimmed ? 0.45 : 1}
                    >
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={isActive ? 24 : 18}
                        fill="var(--card)"
                        stroke={isActive ? "var(--primary)" : "var(--border)"}
                        strokeWidth={isActive ? 3 : 1.6}
                      />
                      <text
                        x={node.x}
                        y={node.y + 4}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="600"
                        fill="var(--foreground)"
                      >
                        {node.label.slice(0, 2).toUpperCase()}
                      </text>
                      <text
                        x={node.x}
                        y={node.y + (isActive ? 40 : 34)}
                        textAnchor="middle"
                        fontSize="11"
                        fill={isActive ? "var(--primary)" : "var(--foreground)"}
                        className="font-sans"
                      >
                        {node.label.length > 22 ? `${node.label.slice(0, 20)}…` : node.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          {/* Selected Entity Detail Card */}
          <aside className="rounded-2xl border border-border/50 bg-card/50 p-6 space-y-5">
            {activeNode ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant="outline"
                      className={`text-[10px] ${LORE_KIND_META[activeNode.kind].badgeClass}`}
                    >
                      {LORE_KIND_META[activeNode.kind].label}
                    </Badge>
                    <span className="text-[11px] font-sans text-muted-foreground">
                      Ch. {activeNode.revealChapter}
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-glow">{activeNode.label}</h2>
                  <p className="font-body text-sm text-foreground/90 leading-relaxed">
                    {activeNode.summary}
                  </p>
                </div>

                <div className="border-t border-border/40 pt-4 space-y-2.5">
                  <h3 className="text-xs font-sans uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-primary" /> Connections (
                    {activeConnections.length})
                  </h3>
                  {activeConnections.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">
                      No direct connections recorded yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {activeConnections.map(({ edge, other, outgoing }) => (
                        <li key={edge.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedId(other.id)}
                            className="w-full text-left rounded-lg border border-border/40 bg-background/40 hover:border-primary/50 p-2.5 text-xs transition-colors"
                          >
                            <span className="text-muted-foreground">
                              {outgoing ? edge.relation : `← ${edge.relation}`}
                            </span>{" "}
                            <strong className="text-foreground">{other.label}</strong>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Select a node to inspect its lore.</p>
            )}
          </aside>
        </div>
      ) : (
        /* Chronological Timeline View */
        <ol className="relative border-l border-primary/30 ml-4 space-y-6 pl-6">
          {timelineNodes.map((node) => (
            <li key={node.id} className="relative">
              <span className="absolute -left-[31px] top-1.5 h-3.5 w-3.5 rounded-full bg-primary ring-4 ring-background" />
              <div className="rounded-xl border border-border/50 bg-card/50 p-4 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[10px] border-primary/40 text-primary">
                    Chapter {node.revealChapter}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${LORE_KIND_META[node.kind].badgeClass}`}
                  >
                    {LORE_KIND_META[node.kind].label}
                  </Badge>
                </div>
                <h3 className="font-display text-lg font-semibold">{node.label}</h3>
                <p className="font-body text-sm text-muted-foreground">{node.summary}</p>
              </div>
            </li>
          ))}
          {hiddenNodeCount > 0 && !(canRevealAll && authorMode) && (
            <li className="relative">
              <span className="absolute -left-[31px] top-1.5 h-3.5 w-3.5 rounded-full bg-muted border border-border ring-4 ring-background" />
              <div className="rounded-xl border border-dashed border-border/60 bg-card/20 p-4 text-xs text-muted-foreground flex items-center gap-2">
                <Lock className="h-4 w-4 text-primary shrink-0" />
                <span>
                  {hiddenNodeCount} future lore node{hiddenNodeCount === 1 ? "" : "s"} remain veiled
                  until more chapters are unlocked.{" "}
                  <Link
                    to="/sanctuary/$roomSlug/chapters"
                    params={{ roomSlug }}
                    className="text-primary underline"
                  >
                    Continue reading
                  </Link>
                </span>
              </div>
            </li>
          )}
        </ol>
      )}
    </div>
  );
}
