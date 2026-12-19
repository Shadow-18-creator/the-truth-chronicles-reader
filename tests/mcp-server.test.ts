import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ToolContext } from "@lovable.dev/mcp-js";
import mcp from "@/lib/mcp/index";
import { supabaseForUser } from "@/lib/mcp/supabase";

describe("MCP server & Supabase client resolution", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("registers the expected MCP metadata and all 6 reader tools", () => {
    expect(mcp.name).toBe("boy-who-saw-the-truth-mcp");
    const toolNames = mcp.tools.map((t) => t.name);
    expect(toolNames).toEqual([
      "list_chapters",
      "get_chapter",
      "list_my_bookmarks",
      "bookmark_chapter",
      "post_comment",
      "whoami",
    ]);
  });

  it("resolves supabaseForUser using SUPABASE_ANON_KEY fallback when SUPABASE_PUBLISHABLE_KEY is unset", () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    delete process.env.SUPABASE_PUBLISHABLE_KEY;
    process.env.SUPABASE_ANON_KEY = "anon-fallback-key";

    const ctx = { getToken: () => "test-jwt-token" } as unknown as ToolContext;
    const client = supabaseForUser(ctx);
    expect(client).toBeDefined();
  });

  it("throws a clear error when Supabase URL or key is missing", () => {
    delete process.env.SUPABASE_URL;
    delete process.env.VITE_SUPABASE_URL;
    delete process.env.SUPABASE_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

    const ctx = { getToken: () => "test-jwt-token" } as unknown as ToolContext;
    expect(() => supabaseForUser(ctx)).toThrow(
      "Supabase URL or publishable key is not configured for MCP.",
    );
  });
});
