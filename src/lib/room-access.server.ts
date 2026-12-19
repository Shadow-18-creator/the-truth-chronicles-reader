import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { asRoomPlatformClient, type RoomPlatformDatabase } from "@/lib/room-database.types";
import { PRIMARY_ROOM_SLUG } from "@/lib/rooms";

/** Returns true if `userId` holds the `admin` or `super_admin` role. */
export async function hasAdminRole(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<boolean> {
  const { data: isAdmin, error } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  if (!error && isAdmin === true) return true;

  const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  return (roles ?? []).some((r) => String(r.role) === "admin" || String(r.role) === "super_admin");
}

/** Throws if `userId` is not a platform admin or super admin. */
export async function assertAdminOrSuperAdmin(
  supabase: SupabaseClient<Database>,
  userId: string,
  message = "Forbidden: admin access required.",
): Promise<void> {
  if (!(await hasAdminRole(supabase, userId))) {
    throw new Error(message);
  }
}

/**
 * Returns true if `userId` owns the sanctuary or is a platform admin managing
 * the primary sanctuary.
 */
export async function canManageSanctuary(
  supabase: SupabaseClient<Database>,
  room: { slug: string; author_id: string | null } | null,
  userId: string,
): Promise<boolean> {
  if (!room) return false;
  if (room.author_id === userId) return true;
  if (room.slug === PRIMARY_ROOM_SLUG) {
    return hasAdminRole(supabase, userId);
  }
  return false;
}

/**
 * Returns `supabaseAdmin` when `SUPABASE_SERVICE_ROLE_KEY` is configured on the
 * server, otherwise falls back to the caller's authenticated RLS client.
 */
export async function getAdminOrUserClient(
  fallbackClient: SupabaseClient<Database>,
): Promise<SupabaseClient<RoomPlatformDatabase>> {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return asRoomPlatformClient(supabaseAdmin);
  }
  return asRoomPlatformClient(fallbackClient);
}
