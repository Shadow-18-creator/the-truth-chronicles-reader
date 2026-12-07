import { supabase } from "@/integrations/supabase/client";

export type Room = {
  id: string;
  slug: string;
  title: string;
  author_name: string;
  author_id?: string | null;
  description?: string | null;
  genre?: string | null;
  tags?: string[] | null;
  cover_url?: string | null;
  banner_url?: string | null;
  is_featured?: boolean;
  status: "published" | "draft" | "archived";
  created_at: string;
};

export type RoomChapter = {
  id: string;
  room_slug: string;
  number: number;
  slug: string;
  title: string;
  summary: string;
  content: string;
  published_at: string;
};

export type RoomSettings = {
  roomSlug: string;
  authorEmail?: string;
  aiProvider: "openai" | "gemini";
  aiKey?: string;
  elevenLabsKey?: string;
  elevenLabsVoiceId?: string;
  customSupabaseUrl?: string;
  customSupabaseKey?: string;
};

// Initial Seed Sanctuaries for the Truth Chronicles Reader App
export const FALLBACK_ROOMS: Room[] = [
  {
    id: "room-truth-chronicles",
    slug: "the-boy-who-saw-the-truth",
    title: "The Boy Who Saw The Truth",
    author_name: "The First Scribe",
    description: "A serial novel of veils and shadows. Journey with the seeker through mystical halls, hidden lore, and forgotten truths.",
    genre: "Mystic Lore",
    tags: ["Mystic", "Dark Fantasy", "Veils", "Lore"],
    is_featured: true,
    status: "published",
    created_at: "2026-06-01T10:00:00Z",
  },
  {
    id: "room-astral-veil",
    slug: "chronicles-of-the-astral-veil",
    title: "Chronicles of the Astral Veil",
    author_name: "Elysia Shadow",
    description: "Echoes from the boundary between the living world and the star-woven sanctum. An independent author sanctuary with its own Keeper, chapters, and celestial lore.",
    genre: "Astral Fantasy",
    tags: ["Astral", "Magic", "Adventure", "Echoes"],
    is_featured: true,
    status: "published",
    created_at: "2026-08-15T10:00:00Z",
  },
];

// Seed Chapters for Room 1: The Boy Who Saw The Truth
export const INITIAL_CHAPTERS_ROOM_1: RoomChapter[] = [
  {
    id: "tbwstt-ch-1",
    room_slug: "the-boy-who-saw-the-truth",
    number: 1,
    slug: "the-first-veil",
    title: "The First Veil",
    summary: "At the stroke of midnight when the moon forgot her name, the boundary between the seen and unseen dissolved into vapor.",
    content: `The hour was neither late nor early; it was the quiet wedge of time that belongs to neither night nor morning. In the old scriptorium, the tallow candle burned with a pale blue tongue, untroubled by any draft.

Kael sat with his ink-stained fingers resting on the vellum. For seventeen years, he had been taught that the stone walls of the sanctuary were solid, that the floor beneath his boots was unyielding rock, and that the shadows cast by the arches were merely the absence of light.

He was wrong.

When he looked again, the mortar between the granite blocks was breathing. Fine threads of silver light pulsed beneath the skin of the stone, like veins carrying cold luminous blood. He blinked, expecting the illusion to fade under the stern scrutiny of reason, but the light only sharpened.

"Some doors only open when the seeker ceases to look with mortal eyes," a voice murmured from the arched doorway.

Kael turned slowly. Standing on the threshold was the Keeper, cloaked in charcoal wool, holding a lantern whose glass was stained with ancient ciphers. The Keeper did not look at the books or the scattered quills; his eyes were fixed on the silver veins in the wall behind Kael.

"You see them now," the Keeper said quietly. "The first veil has torn. From this moment on, you will never walk in the dark without knowing what watches from behind the seams."`,
    published_at: "2026-06-02T12:00:00Z",
  },
  {
    id: "tbwstt-ch-2",
    room_slug: "the-boy-who-saw-the-truth",
    number: 2,
    slug: "echoes-in-the-scriptorium",
    title: "Echoes in the Scriptorium",
    summary: "The Keeper reveals the secret of the living parchment and the three forgotten oaths of the Seekers.",
    content: `The lantern cast long, spider-legged shadows across the high vaulted ceiling. The Keeper stepped forward, his footsteps making no sound upon the flags.

"Every word written in this room leaves an impression not merely on the calfskin, Kael, but upon the ether itself," the Keeper whispered, laying his withered palm upon the open tome. "Look closer."

Kael leaned in. Where the black ink had dried hours ago, tiny ripples now moved across the letters, as though water were running beneath the surface of the parchment. When he leaned closer still, he could hear it: a faint, harmonic hum, like the vibration of a crystal bowl rubbed by damp fingertips.

"What is this book?" Kael breathed.

"It is the chronicle of the unmade," answered the Keeper. "The world believes itself to be complete, governed by laws of iron and clockwork. But those who bear the sight know that creation is an ongoing conversation. And tonight, the conversation has turned to you."`,
    published_at: "2026-06-05T12:00:00Z",
  },
];

// Seed Chapters for Room 2: Chronicles of the Astral Veil
export const INITIAL_CHAPTERS_ROOM_2: RoomChapter[] = [
  {
    id: "cav-ch-1",
    room_slug: "chronicles-of-the-astral-veil",
    number: 1,
    slug: "the-starlit-boundary",
    title: "The Starlit Boundary",
    summary: "Elysia discovers that the constellation above the Citadel has rearranged itself into a spiral not seen in five centuries.",
    content: `The observatory glass was cold against Elysia's temple. Outside the bronze dome, the northern sky stretched like black velvet dusted with crushed diamonds.

For forty nights she had plotted the transit of the constellation Cygnus-Minor. Every chart compiled by the Grand Astrologers insisted that the stars moved in immutable geometric arcs. But tonight, three faint stars at the constellation's crown had deviated. They were spiraling inward, drawn toward an invisible center like petals circling a drain of dark light.

"The astral veil is thinning," she wrote in her cipher notebook. Her hand trembled slightly as she inked the coordinates.

A soft chime resonated through the observatory. It did not come from the pendulum clock on the wall, nor from the bronze astrolabe suspended from the dome. It resonated from within her own breast, a crystalline tone tuned to the frequency of the celestial spiral above.

From the observation dais, a shimmering figure materialized—the Astral Keeper, composed of starlight and sapphire luminescence.

"Seeker of the High Vault," the entity resonated, its voice echoing with the harmonics of distant pulsars. "You have documented what mortals were never intended to calculate. The Astral Chamber is open to you."`,
    published_at: "2026-08-16T12:00:00Z",
  },
  {
    id: "cav-ch-2",
    room_slug: "chronicles-of-the-astral-veil",
    number: 2,
    slug: "the-celestial-cipher",
    title: "The Celestial Cipher",
    summary: "Deciphering the star-woven runes reveals the existence of the Twin Sanctuaries.",
    content: `The star-charts spread across the marble table began to glow with indigo fire. Elysia stepped back, watching in astonishment as the lines connecting the star clusters lifted off the parchment and drifted into the air between her and the Astral Keeper.

"There is not one sanctuary in the cosmos, Elysia, but two," the Keeper spoke. "One is anchored in the deep granite of the Earth, where the Boy of Truth reads the terrestrial veils. The second is suspended here, amidst the stellar winds."

"They are mirrored?" Elysia asked, reaching out toward a floating filament of starlight.

"More than mirrored," the entity replied. "They are entangled. What is scribed in the earthly Scriptorium echoes through our astral halls. And the truth revealed in the stars anchors the light below."`,
    published_at: "2026-08-20T12:00:00Z",
  },
];

export async function fetchRooms(searchQuery?: string): Promise<Room[]> {
  try {
    let query = supabase
      .from("rooms")
      .select("*")
      .eq("status", "published")
      .order("is_featured", { ascending: false })
      .order("created_at", { ascending: false });

    if (searchQuery && searchQuery.trim()) {
      const q = `%${searchQuery.trim().toLowerCase()}%`;
      query = query.or(`title.ilike.${q},author_name.ilike.${q},description.ilike.${q}`);
    }

    const { data, error } = await query;
    const dbRooms = !error && Array.isArray(data) ? (data as Room[]) : [];

    // Always merge in built-in fallback sanctuaries not already present in Supabase
    // so all sanctuaries remain accessible even if the `rooms` table has only partial rows.
    const seenSlugs = new Set(dbRooms.map((r) => r.slug));
    const lower = searchQuery?.trim().toLowerCase() ?? "";
    const missingFallbacks = FALLBACK_ROOMS.filter((r) => {
      if (seenSlugs.has(r.slug)) return false;
      if (!lower) return true;
      return (
        r.title.toLowerCase().includes(lower) ||
        r.author_name.toLowerCase().includes(lower) ||
        r.description?.toLowerCase().includes(lower)
      );
    });

    const merged = [...dbRooms, ...missingFallbacks];
    return merged.length > 0 ? merged : FALLBACK_ROOMS;
  } catch {
    return FALLBACK_ROOMS;
  }
}

export async function fetchRoomBySlug(slug: string): Promise<Room | null> {
  try {
    const { data, error } = await supabase
      .from("rooms")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();

    if (error || !data) {
      return FALLBACK_ROOMS.find((r) => r.slug === slug) ?? null;
    }
    return data as Room;
  } catch {
    return FALLBACK_ROOMS.find((r) => r.slug === slug) ?? null;
  }
}

// Chapter retrieval scoped strictly to the room
export async function fetchRoomChapters(roomSlug: string): Promise<RoomChapter[]> {
  // Primary sanctuary pulls directly from the live Supabase `chapters` table
  if (roomSlug === "the-boy-who-saw-the-truth") {
    try {
      const { data, error } = await supabase
        .from("chapters")
        .select("id, number, slug, title, summary, content, published_at")
        .not("published_at", "is", null)
        .order("number", { ascending: true });

      if (!error && data && data.length > 0) {
        return data.map((row) => ({
          id: row.id,
          room_slug: roomSlug,
          number: row.number,
          slug: row.slug,
          title: row.title,
          summary: row.summary ?? "",
          content: row.content,
          published_at: row.published_at ?? new Date().toISOString(),
        }));
      }
    } catch {
      // fall through to localStorage / defaults
    }
  }

  // Check local room chapters storage first
  const storageKey = `sanctuary_chapters_${roomSlug}`;
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // fallback
  }

  // Initial defaults based on room
  if (roomSlug === "chronicles-of-the-astral-veil") {
    return INITIAL_CHAPTERS_ROOM_2;
  }
  return INITIAL_CHAPTERS_ROOM_1;
}

export async function fetchRoomChapterBySlug(
  roomSlug: string,
  chapterSlug: string
): Promise<RoomChapter | null> {
  if (roomSlug === "the-boy-who-saw-the-truth") {
    try {
      const { data, error } = await supabase
        .from("chapters")
        .select("id, number, slug, title, summary, content, published_at")
        .eq("slug", chapterSlug)
        .not("published_at", "is", null)
        .maybeSingle();

      if (!error && data) {
        return {
          id: data.id,
          room_slug: roomSlug,
          number: data.number,
          slug: data.slug,
          title: data.title,
          summary: data.summary ?? "",
          content: data.content,
          published_at: data.published_at ?? new Date().toISOString(),
        };
      }
    } catch {
      // fall through
    }
  }

  const chapters = await fetchRoomChapters(roomSlug);
  return chapters.find((c) => c.slug === chapterSlug) ?? chapters[0] ?? null;
}

export function saveRoomChapter(roomSlug: string, chapter: RoomChapter): void {
  const storageKey = `sanctuary_chapters_${roomSlug}`;
  try {
    const existing = localStorage.getItem(storageKey);
    let list: RoomChapter[] = existing ? JSON.parse(existing) : [];
    if (list.length === 0) {
      list = roomSlug === "chronicles-of-the-astral-veil" ? [...INITIAL_CHAPTERS_ROOM_2] : [...INITIAL_CHAPTERS_ROOM_1];
    }
    const idx = list.findIndex((c) => c.id === chapter.id || c.slug === chapter.slug);
    if (idx >= 0) {
      list[idx] = chapter;
    } else {
      list.push(chapter);
    }
    localStorage.setItem(storageKey, JSON.stringify(list));
  } catch (e) {
    console.error("Failed to save room chapter", e);
  }
}

export function deleteRoomChapter(roomSlug: string, chapterId: string): void {
  const storageKey = `sanctuary_chapters_${roomSlug}`;
  try {
    const existing = localStorage.getItem(storageKey);
    let list: RoomChapter[] = existing ? JSON.parse(existing) : [];
    if (list.length === 0) {
      list = roomSlug === "chronicles-of-the-astral-veil" ? [...INITIAL_CHAPTERS_ROOM_2] : [...INITIAL_CHAPTERS_ROOM_1];
    }
    list = list.filter((c) => c.id !== chapterId);
    localStorage.setItem(storageKey, JSON.stringify(list));
  } catch (e) {
    console.error("Failed to delete room chapter", e);
  }
}

// Room-specific Settings & Keys (Allows each author to bring their own APIs/DB)
export function getRoomSettings(roomSlug: string): RoomSettings {
  const key = `sanctuary_settings_${roomSlug}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    roomSlug,
    aiProvider: "openai",
  };
}

export const DEFAULT_SANCTUARY_SLUG = "the-boy-who-saw-the-truth";

export function getActiveSanctuarySlug(pathname?: string): string {
  if (pathname) {
    const match = pathname.match(/^\/sanctuary\/([^/]+)/);
    if (match?.[1]) return match[1];
  }
  try {
    const saved = localStorage.getItem("ttc_active_sanctuary");
    if (saved) return saved;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SANCTUARY_SLUG;
}

export function saveRoomSettings(settings: RoomSettings): void {
  const key = `sanctuary_settings_${settings.roomSlug}`;
  try {
    localStorage.setItem(key, JSON.stringify(settings));
  } catch (e) {
    console.error("Failed to save room settings", e);
  }
}
