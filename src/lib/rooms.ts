import { supabase } from "@/integrations/supabase/client";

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
  is_featured: boolean;
  status: "published" | "draft" | "archived";
  created_at: string;
};

const ROOM_COLUMNS =
  "id, slug, title, author_name, author_id, description, genre, tags, cover_url, banner_url, is_featured, status, created_at";

export async function fetchRooms(searchQuery?: string): Promise<Room[]> {
  let query = supabase
    .from("rooms")
    .select(ROOM_COLUMNS)
    .eq("status", "published")
    .order("is_featured", { ascending: false })
    .order("created_at", { ascending: false });

  if (searchQuery?.trim()) {
    const q = `%${searchQuery.trim().toLowerCase()}%`;
    query = query.or(`title.ilike.${q},author_name.ilike.${q},description.ilike.${q}`);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Could not load sanctuaries: ${error.message}`);
  return data ?? [];
}

export async function fetchRoomBySlug(slug: string): Promise<Room | null> {
  const { data, error } = await supabase
    .from("rooms")
    .select(ROOM_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw new Error(`Could not load sanctuary: ${error.message}`);
  return data;
}
