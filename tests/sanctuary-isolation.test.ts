import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { assertAdminOrSuperAdmin, canManageSanctuary } from "@/lib/room-access.server";

function mockRoleClient(roles: string[]): SupabaseClient<Database> {
  return {
    rpc: async (_fn: string, args: { _role?: string }) => ({
      data: roles.includes(String(args?._role)),
      error: null,
    }),
    from: () => ({
      select: () => ({
        eq: async () => ({
          data: roles.map((role) => ({ role })),
          error: null,
        }),
      }),
    }),
  } as unknown as SupabaseClient<Database>;
}

describe("Multi-Author Sanctuary Isolation & RLS Verification", () => {
  it("prevents Author A from managing Author B's sanctuary", async () => {
    const readerClient = mockRoleClient(["reader"]);
    const sanctuaryB = { slug: "sanctuary-b", author_id: "author-b" };

    expect(await canManageSanctuary(readerClient, sanctuaryB, "author-a")).toBe(false);
    expect(await canManageSanctuary(readerClient, sanctuaryB, "author-b")).toBe(true);
  });

  it("prevents ordinary authors from running super-admin/admin-only operations", async () => {
    const authorClient = mockRoleClient([]);
    await expect(assertAdminOrSuperAdmin(authorClient, "author-a")).rejects.toThrow("Forbidden");

    const superAdminClient = mockRoleClient(["super_admin"]);
    await expect(
      assertAdminOrSuperAdmin(superAdminClient, "super-admin-1"),
    ).resolves.toBeUndefined();
  });

  it("enforces RLS on sensitive multi-room tables in SQL migrations", () => {
    const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
    const sqlFiles = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql"));
    const allSql = sqlFiles
      .map((f) => fs.readFileSync(path.join(migrationsDir, f), "utf8"))
      .join("\n");

    expect(allSql).toContain("ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY");
    expect(allSql).toContain("ALTER TABLE public.room_integrations ENABLE ROW LEVEL SECURITY");
    expect(allSql).toContain(
      "ALTER TABLE public.sanctuary_provisioning_runs ENABLE ROW LEVEL SECURITY",
    );
    expect(allSql).toContain("ALTER TABLE public.keeper_reader_progress ENABLE ROW LEVEL SECURITY");
  });
});
