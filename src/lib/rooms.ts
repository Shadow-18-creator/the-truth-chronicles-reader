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

// Fallback in-memory demo rooms if table is not yet migrated in Supabase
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
    created_at: new Date().toISOString(),
  },
  {
    id: "room-astral-veil",
    slug: "chronicles-of-the-astral-veil",
    title: "Chronicles of the Astral Veil",
    author_name: "Elysia Shadow",
    description: "Echoes from the boundary between the living world and the star-woven sanctum. A separate author universe with its own Keeper and Watcher.",
    genre: "Astral Fantasy",
    tags: ["Astral", "Magic", "Adventure", "Echoes"],
    is_featured: false,
    status: "published",
    created_at: new Date().toISOString(),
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
    if (error || !data || data.length === 0) {
      if (searchQuery && searchQuery.trim()) {
        const lower = searchQuery.toLowerCase();
        return FALLBACK_ROOMS.filter(
          (r) =>
            r.title.toLowerCase().includes(lower) ||
            r.author_name.toLowerCase().includes(lower) ||
            r.description?.toLowerCase().includes(lower)
        );
      }
      return FALLBACK_ROOMS;
    }
    return data as Room[];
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
