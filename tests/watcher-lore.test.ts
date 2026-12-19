import { afterEach, describe, expect, it, vi } from "vitest";
import { chunkText, embedTexts, stripHtml } from "@/lib/watcher-ingest.server";
import {
  buildWatcherRetrievalQuery,
  buildWatcherTaskInstruction,
  searchWatcherLoreFallback,
} from "@/lib/watcher-lore.server";

describe("Watcher Lore Retrieval & Author Suggestions", () => {
  const originalKey = process.env.LOVABLE_API_KEY;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalKey === undefined) delete process.env.LOVABLE_API_KEY;
    else process.env.LOVABLE_API_KEY = originalKey;
  });

  it("handles empty text, overlapping chunking, and HTML/script cleaning", () => {
    expect(chunkText("   ")).toEqual([]);
    const chunks = chunkText("A".repeat(250), 100, 20);
    expect(chunks.length).toBeGreaterThanOrEqual(3);

    const cleaned = stripHtml(
      "<div><h1>Title</h1><script>alert(1)</script><style>body{}</style><p>Safe &amp; sound</p></div>",
    );
    expect(cleaned).toBe("Title Safe & sound");
    expect(cleaned).not.toContain("alert");
  });

  it("throws controlled error when embedding key is missing or gateway fails", async () => {
    delete process.env.LOVABLE_API_KEY;
    await expect(embedTexts(["hello"])).rejects.toThrow("Missing LOVABLE_API_KEY");

    process.env.LOVABLE_API_KEY = "test-key";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("rate limited", { status: 429 }));
    await expect(embedTexts(["hello"])).rejects.toThrow("Embedding failed (429)");
  });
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
