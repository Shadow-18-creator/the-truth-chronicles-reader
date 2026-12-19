import { describe, expect, it } from "vitest";
import {
  buildWatcherRetrievalQuery,
  buildWatcherTaskInstruction,
  searchWatcherLoreFallback,
} from "@/lib/watcher-lore.server";

describe("Watcher Lore Retrieval & Author Suggestions", () => {
  it("combines the author's question with draft excerpts for lore retrieval", () => {
    const query = buildWatcherRetrievalQuery(
      "Check consistency",
      "Darius drew the Obsidian Blade inside the Archive of Mirrors.",
    );
    expect(query).toContain("Check consistency");
    expect(query).toContain("Obsidian Blade");
    expect(query).toContain("Archive of Mirrors");
  });

  it("matches relevant lore entries via keyword fallback when embeddings are sparse", () => {
    const sources = [
      {
        title: "Magic System — Mirror Veils",
        raw_text: "Only bloodline seers can shatter a Mirror Veil using silver-etched glyphs.",
      },
      {
        title: "Northern Trade Routes",
        raw_text: "Salt caravans cross the Frozen Steppe every autumn.",
      },
    ];

    const hits = searchWatcherLoreFallback(
      sources,
      "Darius used silver-etched glyphs to shatter the Mirror Veil.",
    );

    expect(hits).toContain("Magic System — Mirror Veils");
    expect(hits).not.toContain("Northern Trade Routes");
  });

  it("generates targeted continuity, polish, and collaborative instructions", () => {
    const consistency = buildWatcherTaskInstruction("consistency", true);
    expect(consistency).toContain("continuity editor");
    expect(consistency).toContain("exact draft quote");
    expect(consistency).toContain("conflicting canon rule");

    const polish = buildWatcherTaskInstruction("polish", true);
    expect(polish).toContain("polished passage first");

    const collab = buildWatcherTaskInstruction("chat", true);
    expect(collab).toContain("lore-grounded suggestions");
  });
});
