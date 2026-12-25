export const SANCTUARY_THEME_IDS = [
  "obsidian-gold",
  "crimson-citadel",
  "emerald-wilds",
  "sunlit-parchment",
  "ivory-archive",
  "lunar-dreamscape",
  "ethereal-mist",
  "amber-scriptorium",
  "astral-glacier",
  "dusk-blossom",
] as const;

export type SanctuaryThemeId = (typeof SANCTUARY_THEME_IDS)[number];

export const DEFAULT_SANCTUARY_THEME_ID: SanctuaryThemeId = "obsidian-gold";

export type SanctuaryThemeDefinition = {
  id: SanctuaryThemeId;
  name: string;
  vibe: string;
  tone: "dark" | "light";
  description: string;
  swatch: {
    bg: string;
    card: string;
    primary: string;
    accent: string;
    text: string;
  };
};

export const SANCTUARY_THEMES: readonly SanctuaryThemeDefinition[] = [
  {
    id: "obsidian-gold",
    name: "Obsidian & Gold",
    vibe: "Dark Mystic",
    tone: "dark",
    description: "Deep void navy with arcane gold — the signature Truth Chronicles look.",
    swatch: {
      bg: "#0d1224",
      card: "#151c33",
      primary: "#d9b05c",
      accent: "#5b6ee1",
      text: "#f2eee5",
    },
  },
  {
    id: "crimson-citadel",
    name: "Crimson Citadel",
    vibe: "Dark Fantasy",
    tone: "dark",
    description: "Charcoal-plum fortress halls lit by aged ruby and forged brass.",
    swatch: {
      bg: "#170e14",
      card: "#241620",
      primary: "#d45c6a",
      accent: "#9e3a4b",
      text: "#f3e8e6",
    },
  },
  {
    id: "emerald-wilds",
    name: "Emerald Wilds",
    vibe: "Natural",
    tone: "dark",
    description: "Ancient moss and deep pine canopy threaded with pale woodland gold.",
    swatch: {
      bg: "#0c1814",
      card: "#13261f",
      primary: "#6bbf8e",
      accent: "#c9a85c",
      text: "#eaf2ec",
    },
  },
  {
    id: "sunlit-parchment",
    name: "Sunlit Parchment",
    vibe: "Light Classic",
    tone: "light",
    description: "Warm cream linen pages with espresso ink and burnished bronze accents.",
    swatch: {
      bg: "#f6efe2",
      card: "#fffaf0",
      primary: "#9c6b2f",
      accent: "#5c4a38",
      text: "#261c14",
    },
  },
  {
    id: "ivory-archive",
    name: "Ivory Archive",
    vibe: "Light Editorial",
    tone: "light",
    description: "Crisp alabaster gallery paper paired with slate ink and royal sapphire.",
    swatch: {
      bg: "#f4f6fa",
      card: "#ffffff",
      primary: "#2f5bb7",
      accent: "#6d7f9e",
      text: "#182236",
    },
  },
  {
    id: "lunar-dreamscape",
    name: "Lunar Dreamscape",
    vibe: "Dreamy",
    tone: "dark",
    description: "Soft indigo twilight veiled with pearl-silver and gentle lavender mist.",
    swatch: {
      bg: "#161529",
      card: "#211f3b",
      primary: "#c4b5fd",
      accent: "#93a5cf",
      text: "#f1eefc",
    },
  },
  {
    id: "ethereal-mist",
    name: "Ethereal Mist",
    vibe: "Natural Ethereal",
    tone: "light",
    description: "Airy dawn seafoam-pearl with soft teal-slate ink and champagne gold.",
    swatch: {
      bg: "#edf5f3",
      card: "#f7fbfa",
      primary: "#2d7d76",
      accent: "#b8954c",
      text: "#18302e",
    },
  },
  {
    id: "amber-scriptorium",
    name: "Amber Scriptorium",
    vibe: "Cozy Library",
    tone: "dark",
    description: "Candlelit walnut shelves bathed in warm honey-amber and soft parchment.",
    swatch: {
      bg: "#17110c",
      card: "#241b13",
      primary: "#e09f4e",
      accent: "#a66c38",
      text: "#f5ece0",
    },
  },
  {
    id: "astral-glacier",
    name: "Astral Glacier",
    vibe: "Mythic Frost",
    tone: "dark",
    description: "Arctic midnight blue sharpened with glacial cyan and crisp starlight.",
    swatch: {
      bg: "#0a1520",
      card: "#122334",
      primary: "#67c8e8",
      accent: "#88a6d6",
      text: "#eaf4fb",
    },
  },
  {
    id: "dusk-blossom",
    name: "Dusk Blossom",
    vibe: "Dreamy Dusk",
    tone: "dark",
    description: "Velvet plum-mauve evening skies warmed with dusty rose-gold highlights.",
    swatch: {
      bg: "#1c121e",
      card: "#2a1b2d",
      primary: "#e39eb1",
      accent: "#c79a6b",
      text: "#f7eef2",
    },
  },
] as const;

const THEME_SET = new Set<string>(SANCTUARY_THEME_IDS);

export function isValidSanctuaryThemeId(
  value: string | null | undefined,
): value is SanctuaryThemeId {
  return typeof value === "string" && THEME_SET.has(value);
}

export function normalizeSanctuaryThemeId(value: string | null | undefined): SanctuaryThemeId {
  return isValidSanctuaryThemeId(value) ? value : DEFAULT_SANCTUARY_THEME_ID;
}

export function getSanctuaryTheme(value: string | null | undefined): SanctuaryThemeDefinition {
  const id = normalizeSanctuaryThemeId(value);
  return SANCTUARY_THEMES.find((t) => t.id === id) ?? SANCTUARY_THEMES[0];
}
