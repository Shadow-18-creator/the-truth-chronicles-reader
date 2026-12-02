import { describe, expect, it, vi } from "vitest";
import { requireCharacterAdministrator } from "@/lib/character-authorization";

describe("character persona authorization", () => {
  it("allows persona changes only when the server role check confirms admin", async () => {
    const verifyRole = vi.fn(async () => true);

    await expect(requireCharacterAdministrator("author-id", verifyRole)).resolves.toBeUndefined();
    expect(verifyRole).toHaveBeenCalledWith("author-id");
  });

  it("rejects non-admin users and role-check failures", async () => {
    await expect(requireCharacterAdministrator("reader-id", async () => false)).rejects.toThrow("Forbidden");
    await expect(requireCharacterAdministrator("", async () => true)).rejects.toThrow("Forbidden");
    await expect(requireCharacterAdministrator("reader-id", async () => { throw new Error("role service unavailable"); })).rejects.toThrow("role service unavailable");
  });
});