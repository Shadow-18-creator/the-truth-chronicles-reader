import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ToolContext } from "@lovable.dev/mcp-js";
import { getMcpProjectRef, supabaseForUser } from "@/lib/mcp/supabase";

let mcp: typeof import("@/lib/mcp/index").default;

beforeAll(async () => {
  process.env.SUPABASE_PROJECT_ID = process.env.SUPABASE_PROJECT_ID || "test-project-ref";
  mcp = (await import("@/lib/mcp/index")).default;
});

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

  it("rejects unauthenticated invocations across all 6 MCP tools", async () => {
    const unauthCtx = {
      isAuthenticated: () => false,
      getToken: () => "",
      getUserId: () => undefined,
      getUserEmail: () => undefined,
    } as unknown as ToolContext;

    for (const tool of mcp.tools) {
      const result = (await tool.handler(
        { slug: "ch-1", number: 1, body: "hello", limit: 5 } as never,
        unauthCtx,
      )) as { isError?: boolean; content: Array<{ text: string }> };
      expect(result.isError).toBe(true);
      expect(result.content[0]?.text).toContain("Not authenticated");
    }
  });

  it("requires slug or number on get_chapter, bookmark_chapter, and post_comment", async () => {
    const authCtx = {
      isAuthenticated: () => true,
      getToken: () => "jwt-token",
      getUserId: () => "user-1",
      getUserEmail: () => "reader@example.com",
    } as unknown as ToolContext;

    for (const name of ["get_chapter", "bookmark_chapter", "post_comment"]) {
      const tool = mcp.tools.find((t) => t.name === name)!;
      const result = (await tool.handler({ body: "Nice chapter!" } as never, authCtx)) as {
        isError?: boolean;
        content: Array<{ text: string }>;
      };
      expect(result.isError).toBe(true);
      expect(result.content[0]?.text).toContain("Provide slug or number");
    }
  });

  it("fails fast when SUPABASE_PROJECT_ID is missing", () => {
    expect(() => getMcpProjectRef({})).toThrow("SUPABASE_PROJECT_ID");
    expect(getMcpProjectRef({ SUPABASE_PROJECT_ID: "abc123" })).toBe("abc123");
  });

  it("declares valid OAuth issuer metadata for authenticated audience", () => {
    expect(mcp.auth).toBeDefined();
    expect(mcp.auth?.type).toBe("oauth");
  });
});
