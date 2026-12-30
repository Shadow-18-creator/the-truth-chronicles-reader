import { describe, expect, it } from "vitest";
import { SANCTUARY_THEME_IDS } from "@/lib/sanctuary-themes";
import {
  calculateContrastRatio,
  runContrastGuardAgent,
  runPerformanceTunerAgent,
  runPrefetchPlannerAgent,
} from "@/lib/ui-swarm";

describe("Lightweight UI Swarm Agents", () => {
  it("throttles motion cleanly on reduced motion, low unplugged battery, or low FPS", () => {
    expect(runPerformanceTunerAgent({ prefersReducedMotion: true })).toMatchObject({
      tier: "swift",
      pauseAurora: true,
      particleDensity: 0,
      reason: "reduced-motion",
    });

    expect(runPerformanceTunerAgent({ batteryLevel: 0.15, charging: false })).toMatchObject({
      tier: "swift",
      pauseAurora: true,
      reason: "low-battery",
    });

    // Charging devices keep full experience even when battery % is low
    expect(runPerformanceTunerAgent({ batteryLevel: 0.15, charging: true }).tier).toBe("full");

    expect(runPerformanceTunerAgent({ avgFps: 22 })).toMatchObject({
      tier: "swift",
      pauseAurora: true,
      reason: "low-fps",
    });

    expect(runPerformanceTunerAgent({ deviceMemoryGb: 4 })).toMatchObject({
      tier: "lite",
      pauseAurora: false,
      particleDensity: 0.4,
    });

    expect(runPerformanceTunerAgent({ avgFps: 60, deviceMemoryGb: 8 })).toMatchObject({
      tier: "full",
      pauseAurora: false,
      particleDensity: 1,
    });
  });

  it("plans adjacent chapter prefetches safely at start, middle, and end", () => {
    const chapters = [{ slug: "ch-1" }, { slug: "ch-2" }, { slug: "ch-3" }];

    expect(runPrefetchPlannerAgent(chapters, "ch-1")).toEqual({
      nextSlug: "ch-2",
      prevSlug: null,
      targets: ["ch-2"],
    });
    expect(runPrefetchPlannerAgent(chapters, "ch-2")).toEqual({
      nextSlug: "ch-3",
      prevSlug: "ch-1",
      targets: ["ch-3", "ch-1"],
    });
    expect(runPrefetchPlannerAgent(chapters, "ch-3")).toEqual({
      nextSlug: null,
      prevSlug: "ch-2",
      targets: ["ch-2"],
    });
    expect(runPrefetchPlannerAgent(chapters, "missing").targets).toEqual([]);
    expect(runPrefetchPlannerAgent([], "ch-1").targets).toEqual([]);
  });

  it("verifies WCAG AA contrast (>= 4.5:1) across all 10 sanctuary themes", () => {
    expect(calculateContrastRatio("#ffffff", "#000000")).toBe(21);
    expect(calculateContrastRatio("bad", "#000000")).toBeNull();

    for (const id of SANCTUARY_THEME_IDS) {
      const report = runContrastGuardAgent(id);
      expect(report.accessibleAA).toBe(true);
      expect(report.textOnBg).toBeGreaterThanOrEqual(4.5);
      expect(report.textOnCard).toBeGreaterThanOrEqual(4.5);
    }
  });
});
