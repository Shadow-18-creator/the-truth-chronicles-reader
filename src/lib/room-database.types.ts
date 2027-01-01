import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type RoomTable = {
  Row: {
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
    theme_id: string | null;
    created_at: string | null;
    updated_at: string | null;
  };
  Insert: {
    id?: string;
    slug: string;
    title: string;
    author_name: string;
    author_id?: string | null;
    description?: string | null;
    genre?: string | null;
    tags?: string[] | null;
    cover_url?: string | null;
    banner_url?: string | null;
    is_featured?: boolean | null;
    status?: string | null;
    theme_id?: string | null;
    created_at?: string | null;
    updated_at?: string | null;
  };
  Update: {
    id?: string;
    slug?: string;
    title?: string;
    author_name?: string;
    author_id?: string | null;
    description?: string | null;
    genre?: string | null;
    tags?: string[] | null;
    cover_url?: string | null;
    banner_url?: string | null;
    is_featured?: boolean | null;
    status?: string | null;
    theme_id?: string | null;
    created_at?: string | null;
    updated_at?: string | null;
  };
  Relationships: [];
};

type RoomIntegrationTable = {
  Row: {
    room_id: string;
    config_ciphertext: string;
    config_nonce: string;
    key_version: number;
    updated_at: string;
  };
  Insert: {
    room_id: string;
    config_ciphertext: string;
    config_nonce: string;
    key_version?: number;
    updated_at?: string;
  };
  Update: {
    room_id?: string;
    config_ciphertext?: string;
    config_nonce?: string;
    key_version?: number;
    updated_at?: string;
  };
  Relationships: [];
};

type ChapterTable = PublicSchema["Tables"]["chapters"];
type RoomChapterTable = Omit<ChapterTable, "Row" | "Insert" | "Update"> & {
  Row: ChapterTable["Row"] & { room_id: string | null; source_chapter_id?: string | null };
  Insert: ChapterTable["Insert"] & { room_id?: string | null; source_chapter_id?: string | null };
  Update: ChapterTable["Update"] & { room_id?: string | null; source_chapter_id?: string | null };
};

type ProvisioningRunTable = {
  Row: {
    id: string;
    room_id: string;
    triggered_by: string | null;
    status: "running" | "succeeded" | "failed";
    steps_json: unknown;
    synced_chapters: number;
    synced_personas: number;
    error_message: string | null;
    created_at: string;
  };
  Insert: {
    id?: string;
    room_id: string;
    triggered_by?: string | null;
    status: "running" | "succeeded" | "failed";
    steps_json?: unknown;
    synced_chapters?: number;
    synced_personas?: number;
    error_message?: string | null;
    created_at?: string;
  };
  Update: {
    status?: "running" | "succeeded" | "failed";
    steps_json?: unknown;
    synced_chapters?: number;
    synced_personas?: number;
    error_message?: string | null;
  };
  Relationships: [];
};

type SanctuaryOwnerInviteTable = {
  Row: {
    id: string;
    room_id: string;
    email_ciphertext: string;
    email_nonce: string;
    key_version: number;
    token_hash: string;
    created_by: string | null;
    expires_at: string;
    claimed_by: string | null;
    claimed_at: string | null;
    revoked_at: string | null;
    created_at: string;
  };
  Insert: {
    id?: string;
    room_id: string;
    email_ciphertext: string;
    email_nonce: string;
    key_version?: number;
    token_hash: string;
    created_by?: string | null;
    expires_at: string;
    claimed_by?: string | null;
    claimed_at?: string | null;
    revoked_at?: string | null;
    created_at?: string;
  };
  Update: {
    claimed_by?: string | null;
    claimed_at?: string | null;
    revoked_at?: string | null;
  };
  Relationships: [];
};

type PublicSchema = Database["public"];
type RoomPlatformSchema = Omit<PublicSchema, "Tables"> & {
  Tables: Omit<PublicSchema["Tables"], "chapters"> & {
    chapters: RoomChapterTable;
    rooms: RoomTable;
    room_integrations: RoomIntegrationTable;
    sanctuary_provisioning_runs: ProvisioningRunTable;
    sanctuary_owner_invites: SanctuaryOwnerInviteTable;
  };
};

export type RoomPlatformDatabase = Omit<Database, "public"> & {
  public: RoomPlatformSchema;
};

/** Adds the room tables defined by the project migrations to the generated client type. */
export function asRoomPlatformClient(
  client: SupabaseClient<Database>,
): SupabaseClient<RoomPlatformDatabase> {
  return client as unknown as SupabaseClient<RoomPlatformDatabase>;
}
