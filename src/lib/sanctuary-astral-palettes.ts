import { normalizeSanctuaryThemeId, type SanctuaryThemeId } from "@/lib/sanctuary-themes";

export type Vec3 = readonly [number, number, number];

export type SanctuaryAstralPalette = {
  /** Base backdrop RGB in [0..1] */
  base: Vec3;
  /** Primary drifting aurora/nebula ribbon RGB in [0..1] */
  auroraA: Vec3;
  /** Secondary drifting aurora/nebula ribbon RGB in [0..1] */
  auroraB: Vec3;
  /** Subtle highlight shimmer RGB in [0..1] */
  auroraC: Vec3;
  /** Primary star/mote RGB in [0..1] */
  starA: Vec3;
  /** Secondary star/mote RGB in [0..1] */
  starB: Vec3;
  /** True for light-mode palettes (renders airy sunlit/pearl washes instead of deep space) */
  isLight: boolean;
  /** CSS fallback gradient layers for non-WebGL / low-power devices */
  css: {
    base: string;
    cloudA: string;
    cloudB: string;
    cloudC: string;
    mote: string;
  };
};

/**
 * Bespoke sanctuary-only Astral Mode palettes for all 10 Swift-mode templates.
 * Each aurora complements the mood and tone of its matching static theme.
 */
export const SANCTUARY_ASTRAL_PALETTES: Record<SanctuaryThemeId, SanctuaryAstralPalette> = {
  "obsidian-gold": {
    base: [0.014, 0.02, 0.048],
    auroraA: [0.16, 0.14, 0.44],
    auroraB: [0.05, 0.34, 0.6],
    auroraC: [0.58, 0.43, 0.14],
    starA: [0.68, 0.84, 1.0],
    starB: [0.98, 0.84, 0.52],
    isLight: false,
    css: {
      base: "radial-gradient(ellipse at top, #172144 0%, #0d1224 58%, #070a16 100%)",
      cloudA: "rgba(76, 86, 200, 0.30)",
      cloudB: "rgba(24, 118, 196, 0.28)",
      cloudC: "rgba(217, 176, 92, 0.16)",
      mote: "#f3d896",
    },
  },
  "crimson-citadel": {
    base: [0.055, 0.018, 0.032],
    auroraA: [0.46, 0.08, 0.16],
    auroraB: [0.28, 0.06, 0.22],
    auroraC: [0.72, 0.34, 0.18],
    starA: [1.0, 0.72, 0.64],
    starB: [0.95, 0.52, 0.42],
    isLight: false,
    css: {
      base: "radial-gradient(ellipse at top, #2c121e 0%, #170e14 58%, #0c060a 100%)",
      cloudA: "rgba(182, 42, 68, 0.30)",
      cloudB: "rgba(116, 32, 74, 0.26)",
      cloudC: "rgba(212, 118, 72, 0.18)",
      mote: "#f5b8a8",
    },
  },
  "emerald-wilds": {
    base: [0.018, 0.048, 0.036],
    auroraA: [0.06, 0.36, 0.24],
    auroraB: [0.1, 0.46, 0.34],
    auroraC: [0.56, 0.48, 0.18],
    starA: [0.72, 0.96, 0.8],
    starB: [0.95, 0.86, 0.52],
    isLight: false,
    css: {
      base: "radial-gradient(ellipse at top, #123026 0%, #0c1814 58%, #060e0b 100%)",
      cloudA: "rgba(38, 152, 108, 0.28)",
      cloudB: "rgba(22, 128, 104, 0.24)",
      cloudC: "rgba(201, 168, 92, 0.16)",
      mote: "#d9f0b8",
    },
  },
  "sunlit-parchment": {
    base: [0.965, 0.937, 0.886],
    auroraA: [0.91, 0.78, 0.56],
    auroraB: [0.95, 0.85, 0.68],
    auroraC: [0.84, 0.66, 0.42],
    starA: [0.88, 0.68, 0.36],
    starB: [0.76, 0.56, 0.32],
    isLight: true,
    css: {
      base: "radial-gradient(ellipse at top, #fffaf0 0%, #f6efe2 58%, #ece0c9 100%)",
      cloudA: "rgba(218, 174, 104, 0.24)",
      cloudB: "rgba(238, 202, 146, 0.28)",
      cloudC: "rgba(182, 134, 72, 0.16)",
      mote: "#b07d3c",
    },
  },
  "ivory-archive": {
    base: [0.957, 0.965, 0.98],
    auroraA: [0.68, 0.78, 0.94],
    auroraB: [0.78, 0.84, 0.95],
    auroraC: [0.56, 0.68, 0.9],
    starA: [0.34, 0.52, 0.86],
    starB: [0.62, 0.74, 0.94],
    isLight: true,
    css: {
      base: "radial-gradient(ellipse at top, #ffffff 0%, #f4f6fa 58%, #e4eaf5 100%)",
      cloudA: "rgba(110, 148, 224, 0.20)",
      cloudB: "rgba(164, 186, 232, 0.24)",
      cloudC: "rgba(74, 114, 198, 0.14)",
      mote: "#4f72b8",
    },
  },
  "lunar-dreamscape": {
    base: [0.036, 0.032, 0.072],
    auroraA: [0.28, 0.2, 0.56],
    auroraB: [0.18, 0.28, 0.52],
    auroraC: [0.56, 0.44, 0.78],
    starA: [0.86, 0.82, 1.0],
    starB: [0.76, 0.88, 1.0],
    isLight: false,
    css: {
      base: "radial-gradient(ellipse at top, #28234a 0%, #161529 58%, #0b0a18 100%)",
      cloudA: "rgba(148, 122, 238, 0.30)",
      cloudB: "rgba(96, 126, 212, 0.26)",
      cloudC: "rgba(196, 181, 253, 0.18)",
      mote: "#e4dcff",
    },
  },
  "ethereal-mist": {
    base: [0.929, 0.961, 0.953],
    auroraA: [0.58, 0.84, 0.82],
    auroraB: [0.74, 0.88, 0.86],
    auroraC: [0.86, 0.78, 0.58],
    starA: [0.28, 0.64, 0.6],
    starB: [0.78, 0.66, 0.38],
    isLight: true,
    css: {
      base: "radial-gradient(ellipse at top, #f8fcfb 0%, #edf5f3 58%, #d9ebe7 100%)",
      cloudA: "rgba(92, 186, 178, 0.22)",
      cloudB: "rgba(146, 206, 200, 0.24)",
      cloudC: "rgba(202, 170, 102, 0.16)",
      mote: "#3e8f88",
    },
  },
  "amber-scriptorium": {
    base: [0.052, 0.032, 0.018],
    auroraA: [0.46, 0.24, 0.07],
    auroraB: [0.32, 0.16, 0.06],
    auroraC: [0.78, 0.52, 0.18],
    starA: [1.0, 0.84, 0.56],
    starB: [0.96, 0.68, 0.34],
    isLight: false,
    css: {
      base: "radial-gradient(ellipse at top, #2e1e10 0%, #17110c 58%, #0d0805 100%)",
      cloudA: "rgba(212, 134, 52, 0.28)",
      cloudB: "rgba(148, 86, 36, 0.26)",
      cloudC: "rgba(240, 184, 96, 0.18)",
      mote: "#f7d494",
    },
  },
  "astral-glacier": {
    base: [0.014, 0.036, 0.06],
    auroraA: [0.06, 0.38, 0.54],
    auroraB: [0.1, 0.52, 0.62],
    auroraC: [0.44, 0.72, 0.92],
    starA: [0.74, 0.95, 1.0],
    starB: [0.88, 0.94, 1.0],
    isLight: false,
    css: {
      base: "radial-gradient(ellipse at top, #12314a 0%, #0a1520 58%, #050b12 100%)",
      cloudA: "rgba(44, 178, 218, 0.30)",
      cloudB: "rgba(56, 134, 206, 0.26)",
      cloudC: "rgba(148, 224, 248, 0.18)",
      mote: "#c8f1ff",
    },
  },
  "dusk-blossom": {
    base: [0.06, 0.03, 0.058],
    auroraA: [0.44, 0.18, 0.36],
    auroraB: [0.56, 0.26, 0.32],
    auroraC: [0.74, 0.5, 0.32],
    starA: [0.98, 0.8, 0.86],
    starB: [0.98, 0.84, 0.68],
    isLight: false,
    css: {
      base: "radial-gradient(ellipse at top, #361c34 0%, #1c121e 58%, #0f0810 100%)",
      cloudA: "rgba(196, 108, 152, 0.28)",
      cloudB: "rgba(176, 98, 128, 0.24)",
      cloudC: "rgba(222, 170, 126, 0.18)",
      mote: "#f7cfdb",
    },
  },
};

export function getSanctuaryAstralPalette(
  themeId: string | null | undefined,
): SanctuaryAstralPalette {
  return SANCTUARY_ASTRAL_PALETTES[normalizeSanctuaryThemeId(themeId)];
}
