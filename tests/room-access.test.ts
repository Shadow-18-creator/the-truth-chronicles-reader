import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import {
  assertAdminOrSuperAdmin,
  canManageSanctuary,
  hasAdminRole,
} from "@/lib/room-access.server";
import { PRIMARY_ROOM_SLUG } from "@/lib/rooms";

type RoleRow = { role: string };

type RpcResponse = { data: unknown; error: unknown };

type SupabaseMockOptions = {
  /** Result returned by `supabase.rpc("has_role", ...)`. */
  rpc?: (fn: string, args: Record<string, unknown>) => RpcResponse | Promise<RpcResponse>;
  /** Rows returned by `supabase.from("user_roles").select("role").eq(...)`. */
  roles?: RoleRow[] | null;
  /** Error returned by the `user_roles` lookup. */
  rolesError?: unknown;
};

/** Builds a minimal Supabase client double covering the calls room-access makes. */
function createSupabaseMock(options: SupabaseMockOptions = {}) {
  const rpc = vi.fn(async (fn: string, args: Record<string, unknown>) => {
    if (options.rpc) return options.rpc(fn, args);
    return { data: null, error: null };
  });
  const eq = vi.fn(async () => ({ data: options.roles ?? [], error: options.rolesError ?? null }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));

  const client = { rpc, from } as unknown as SupabaseClient<Database>;

  return { client, rpc, from, select, eq };
}

const USER_ID = "user-123";
const OTHER_USER_ID = "user-456";

describe("hasAdminRole", () => {
  it("returns true when the has_role RPC reports an admin", async () => {
    const { client, rpc, from } = createSupabaseMock({
      rpc: () => ({ data: true, error: null }),
    });

    await expect(hasAdminRole(client, USER_ID)).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("has_role", { _user_id: USER_ID, _role: "admin" });
    expect(from).not.toHaveBeenCalled();
  });

  it("falls back to user_roles when the RPC errors", async () => {
    const { client, rpc, from, select, eq } = createSupabaseMock({
      rpc: () => ({ data: null, error: { message: "function has_role does not exist" } }),
      roles: [{ role: "admin" }],
    });

    await expect(hasAdminRole(client, USER_ID)).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledWith("user_roles");
    expect(select).toHaveBeenCalledWith("role");
    expect(eq).toHaveBeenCalledWith("user_id", USER_ID);
  });

  it("treats a super_admin row as admin access", async () => {
    const { client } = createSupabaseMock({
      rpc: () => ({ data: false, error: null }),
      roles: [{ role: "super_admin" }],
    });

    await expect(hasAdminRole(client, USER_ID)).resolves.toBe(true);
  });

  it("returns false when neither the RPC nor the role rows grant admin", async () => {
    const { client, from } = createSupabaseMock({
      rpc: () => ({ data: false, error: null }),
      roles: [{ role: "user" }, { role: "author" }],
    });

    await expect(hasAdminRole(client, USER_ID)).resolves.toBe(false);
    expect(from).toHaveBeenCalledTimes(1);
  });

  it("returns false when the role lookup returns no rows", async () => {
    const { client } = createSupabaseMock({
      rpc: () => ({ data: null, error: { message: "rpc unavailable" } }),
      roles: null,
    });

    await expect(hasAdminRole(client, USER_ID)).resolves.toBe(false);
  });

  it("does not treat a non-boolean RPC payload as admin", async () => {
    const { client, from } = createSupabaseMock({
      rpc: () => ({ data: "true", error: null }),
      roles: [{ role: "user" }],
    });

    await expect(hasAdminRole(client, USER_ID)).resolves.toBe(false);
    expect(from).toHaveBeenCalledTimes(1);
  });
});

describe("assertAdminOrSuperAdmin", () => {
  it("resolves for an admin", async () => {
    const { client } = createSupabaseMock({ rpc: () => ({ data: true, error: null }) });

    await expect(assertAdminOrSuperAdmin(client, USER_ID)).resolves.toBeUndefined();
  });

  it("resolves for a super admin found in user_roles", async () => {
    const { client } = createSupabaseMock({
      rpc: () => ({ data: null, error: { message: "rpc unavailable" } }),
      roles: [{ role: "super_admin" }],
    });

    await expect(assertAdminOrSuperAdmin(client, USER_ID)).resolves.toBeUndefined();
  });

  it("throws the default message for a regular user", async () => {
    const { client } = createSupabaseMock({
      rpc: () => ({ data: false, error: null }),
      roles: [{ role: "user" }],
    });

    await expect(assertAdminOrSuperAdmin(client, USER_ID)).rejects.toThrow(
      "Forbidden: admin access required.",
    );
  });

  it("throws the caller-supplied message", async () => {
    const { client } = createSupabaseMock({ roles: [] });

    await expect(
      assertAdminOrSuperAdmin(client, USER_ID, "Only owners may rotate credentials."),
    ).rejects.toThrow("Only owners may rotate credentials.");
  });

  it("rejects when the role lookup itself fails", async () => {
    const { client } = createSupabaseMock({
      rpc: () => ({ data: null, error: { message: "rpc unavailable" } }),
      roles: null,
      rolesError: { message: "permission denied" },
    });

    await expect(assertAdminOrSuperAdmin(client, USER_ID)).rejects.toThrow(/admin access required/);
  });
});

describe("canManageSanctuary", () => {
  const room = { slug: "another-sanctuary", author_id: OTHER_USER_ID };
  const primaryRoom = { slug: PRIMARY_ROOM_SLUG, author_id: OTHER_USER_ID };

  it("returns false for a missing room without touching the database", async () => {
    const { client, rpc, from } = createSupabaseMock();

    await expect(canManageSanctuary(client, null, USER_ID)).resolves.toBe(false);
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it("lets the sanctuary owner manage their room without an admin lookup", async () => {
    const { client, rpc, from } = createSupabaseMock();

    await expect(
      canManageSanctuary(client, { ...room, author_id: USER_ID }, USER_ID),
    ).resolves.toBe(true);
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it("lets a platform admin manage the primary sanctuary", async () => {
    const { client, rpc } = createSupabaseMock({ rpc: () => ({ data: true, error: null }) });

    await expect(canManageSanctuary(client, primaryRoom, USER_ID)).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith("has_role", { _user_id: USER_ID, _role: "admin" });
  });

  it("denies a non-admin access to the primary sanctuary", async () => {
    const { client } = createSupabaseMock({
      rpc: () => ({ data: false, error: null }),
      roles: [{ role: "user" }],
    });

    await expect(canManageSanctuary(client, primaryRoom, USER_ID)).resolves.toBe(false);
  });

  it("denies a platform admin access to another user's sanctuary", async () => {
    const { client, rpc, from } = createSupabaseMock({
      rpc: () => ({ data: true, error: null }),
    });

    await expect(canManageSanctuary(client, room, USER_ID)).resolves.toBe(false);
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it("denies access when a non-primary sanctuary has no recorded owner", async () => {
    const { client } = createSupabaseMock();

    await expect(
      canManageSanctuary(client, { slug: "orphan-sanctuary", author_id: null }, USER_ID),
    ).resolves.toBe(false);
  });
});
