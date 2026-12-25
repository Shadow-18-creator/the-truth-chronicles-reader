import { supabase } from "@/integrations/supabase/client";
import { asRoomPlatformClient } from "@/lib/room-database.types";

export type Room = {
  id: string;
  slug: string;
  title: string;
  author_name: string;
  author_id: string | null;
  description: string | null;
  genre: string | null;
  tags: string[] | null;
  cover_url: string | null;
  banner_url: string | null;
  is_featured: boolean | null;
  status: string | null;
  created_at: string | null;
  theme_id?: string | null;
};

export const PRIMARY_ROOM_SLUG = "the-boy-who-saw-the-truth";

export const PRIMARY_ROOM_FALLBACK: Room = {
  id: "primary-room",
  slug: PRIMARY_ROOM_SLUG,
  title: "The Boy Who Saw The Truth",
  author_name: "Super Admin",
  author_id: null,
  description:
    "The original serialized dark-fantasy chronicle, complete with The Keeper, Community Halls, Character Personas, and The Scriptorium.",
  genre: "Dark Fantasy",
  tags: ["chronicle", "mystery", "magic", "prophecy"],
  cover_url: null,
  banner_url: null,
  is_featured: true,
  status: "published",
  created_at: "2026-01-01T00:00:00.000Z",
  theme_id: "obsidian-gold",
};

function isMissingRoomsTableError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("could not find the table") ||
    lower.includes("pgrst205") ||
    lower.includes('relation "public.rooms" does not exist')
  );
}

const ROOM_COLUMNS =
  "id, slug, title, author_name, author_id, description, genre, tags, cover_url, banner_url, is_featured, status, created_at, theme_id";
const ROOM_COLUMNS_LEGACY =
  "id, slug, title, author_name, author_id, description, genre, tags, cover_url, banner_url, is_featured, status, created_at";

function isMissingThemeColumnError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("theme_id") && (lower.includes("does not exist") || lower.includes("schema"))
  );
}

export async function fetchRooms(searchQuery?: string): Promise<Room[]> {
  let query = asRoomPlatformClient(supabase)
    .from("rooms")
    .select(ROOM_COLUMNS)
    .eq("status", "published")
    .order("is_featured", { ascending: false })
    .order("created_at", { ascending: false });

  if (searchQuery?.trim()) {
    const q = `%${searchQuery.trim().toLowerCase()}%`;
    query = query.or(`title.ilike.${q},author_name.ilike.${q},description.ilike.${q}`);
  }

  let { data, error } = await query;
  if (error && isMissingThemeColumnError(error.message)) {
    let fallbackQuery = asRoomPlatformClient(supabase)
      .from("rooms")
      .select(ROOM_COLUMNS_LEGACY)
      .eq("status", "published")
      .order("is_featured", { ascending: false })
      .order("created_at", { ascending: false });
    if (searchQuery?.trim()) {
      const q = `%${searchQuery.trim().toLowerCase()}%`;
      fallbackQuery = fallbackQuery.or(
        `title.ilike.${q},author_name.ilike.${q},description.ilike.${q}`,
      );
    }
    const retry = await fallbackQuery;
    data = retry.data as typeof data;
    error = retry.error;
  }
  if (error) {
    if (isMissingRoomsTableError(error.message)) {
      if (!searchQuery?.trim()) return [PRIMARY_ROOM_FALLBACK];
      const term = searchQuery.trim().toLowerCase();
      const hay =
        `${PRIMARY_ROOM_FALLBACK.title} ${PRIMARY_ROOM_FALLBACK.author_name} ${PRIMARY_ROOM_FALLBACK.description ?? ""}`.toLowerCase();
      return hay.includes(term) ? [PRIMARY_ROOM_FALLBACK] : [];
    }
    throw new Error(`Could not load sanctuaries: ${error.message}`);
  }
  return (data ?? []) as unknown as Room[];
}

export async function fetchRoomBySlug(slug: string): Promise<Room | null> {
  let { data, error } = await asRoomPlatformClient(supabase)
    .from("rooms")
    .select(ROOM_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();

  if (error && isMissingThemeColumnError(error.message)) {
    const retry = await asRoomPlatformClient(supabase)
      .from("rooms")
      .select(ROOM_COLUMNS_LEGACY)
      .eq("slug", slug)
      .maybeSingle();
    data = retry.data as typeof data;
    error = retry.error;
  }

  if (error) {
    if (slug === PRIMARY_ROOM_SLUG && isMissingRoomsTableError(error.message)) {
      return PRIMARY_ROOM_FALLBACK;
    }
    throw new Error(`Could not load sanctuary: ${error.message}`);
  }
  if (!data && slug === PRIMARY_ROOM_SLUG) {
    return PRIMARY_ROOM_FALLBACK;
  }
  return data as unknown as Room | null;
}
