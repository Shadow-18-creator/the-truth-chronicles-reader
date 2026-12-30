import { getSanctuaryTheme } from "@/lib/sanctuary-themes";

export type UiPerformanceTier = "full" | "lite" | "swift";

export type UiPerformanceInput = {
  avgFps?: number;
  batteryLevel?: number;
  charging?: boolean;
  prefersReducedMotion?: boolean;
  deviceMemoryGb?: number;
};

export type UiPerformanceDecision = {
  tier: UiPerformanceTier;
  pauseAurora: boolean;
  particleDensity: number;
  reason: string;
};

/**
 * Agent 1: PerformanceTunerAgent
 * Keeps phones and low-memory devices smooth by dialing back motion/particles
 * when FPS drops, battery is low (unplugged), or reduced motion is requested.
 */
export function runPerformanceTunerAgent(input: UiPerformanceInput): UiPerformanceDecision {
  if (input.prefersReducedMotion) {
    return { tier: "swift", pauseAurora: true, particleDensity: 0, reason: "reduced-motion" };
  }
  if (
    typeof input.batteryLevel === "number" &&
    input.batteryLevel > 0 &&
    input.batteryLevel <= 0.2 &&
    input.charging !== true
  ) {
    return { tier: "swift", pauseAurora: true, particleDensity: 0, reason: "low-battery" };
  }
  if (typeof input.avgFps === "number" && input.avgFps > 0 && input.avgFps < 30) {
    return { tier: "swift", pauseAurora: true, particleDensity: 0, reason: "low-fps" };
  }
  if (
    (typeof input.avgFps === "number" && input.avgFps > 0 && input.avgFps < 48) ||
    (typeof input.deviceMemoryGb === "number" &&
      input.deviceMemoryGb > 0 &&
      input.deviceMemoryGb <= 4)
  ) {
    return { tier: "lite", pauseAurora: false, particleDensity: 0.4, reason: "balanced-device" };
  }
  return { tier: "full", pauseAurora: false, particleDensity: 1, reason: "optimal" };
}

export type PrefetchPlan = {
  nextSlug: string | null;
  prevSlug: string | null;
  targets: string[];
};

/**
 * Agent 2: PrefetchPlannerAgent
 * Determines which adjacent chapter(s) to warm in React Query cache during idle time
 * so clicking Next/Previous feels instantaneous.
 */
export function runPrefetchPlannerAgent(
  chapters: ReadonlyArray<{ slug: string }>,
  currentSlug: string | undefined,
): PrefetchPlan {
  if (!currentSlug || chapters.length === 0) {
    return { nextSlug: null, prevSlug: null, targets: [] };
  }
  const idx = chapters.findIndex((c) => c.slug === currentSlug);
  if (idx === -1) return { nextSlug: null, prevSlug: null, targets: [] };

  const nextSlug = idx < chapters.length - 1 ? chapters[idx + 1].slug : null;
  const prevSlug = idx > 0 ? chapters[idx - 1].slug : null;
  const targets = [nextSlug, prevSlug].filter((s): s is string => Boolean(s));
  return { nextSlug, prevSlug, targets };
}

function parseHexColor(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance(hex: string): number | null {
  const rgb = parseHexColor(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function calculateContrastRatio(fgHex: string, bgHex: string): number | null {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  if (l1 === null || l2 === null) return null;
  const [lighter, darker] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export type ContrastReport = {
  themeId: string;
  textOnBg: number;
  textOnCard: number;
  accessibleAA: boolean;
};

/**
 * Agent 3: ContrastGuardAgent
 * Verifies WCAG AA readability (>= 4.5:1) for any sanctuary theme palette.
 */
export function runContrastGuardAgent(themeId: string): ContrastReport {
  const theme = getSanctuaryTheme(themeId);
  const textOnBg = calculateContrastRatio(theme.swatch.text, theme.swatch.bg) ?? 0;
  const textOnCard = calculateContrastRatio(theme.swatch.text, theme.swatch.card) ?? 0;
  return {
    themeId: theme.id,
    textOnBg,
    textOnCard,
    accessibleAA: textOnBg >= 4.5 && textOnCard >= 4.5,
  };
}
