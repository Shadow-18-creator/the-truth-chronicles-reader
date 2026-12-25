import { describe, expect, it } from "vitest";
import {
  canReadUnscopedWatcherChapters,
  getWatcherKnowledgeAccess,
} from "@/lib/watcher-chat-security";

describe("Watcher training access", () => {
  it("keeps global lore and configuration exclusive to administrators", () => {
    expect(getWatcherKnowledgeAccess(true)).toEqual({
      includeGlobalTraining: true,
    });
  });

  it("prevents sanctuary authors from reading global private training", () => {
    expect(getWatcherKnowledgeAccess(false)).toEqual({
      includeGlobalTraining: false,
    });
  });

  it("keeps chapter retrieval inside the requested sanctuary", () => {
    expect(canReadUnscopedWatcherChapters(false, true, false)).toBe(false);
    expect(canReadUnscopedWatcherChapters(true, true, false)).toBe(false);
    expect(canReadUnscopedWatcherChapters(true, false, false)).toBe(true);
    expect(canReadUnscopedWatcherChapters(true, true, true)).toBe(true);
  });
});
