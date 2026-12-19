import { createClient } from "@supabase/supabase-js";
import type { ToolContext } from "@lovable.dev/mcp-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Resolves the required Supabase project ref for MCP OAuth issuer setup.
 * Fails fast with a descriptive error instead of silently falling back to a placeholder.
 */
export function getMcpProjectRef(env: Record<string, string | undefined> = process.env): string {
  const projectRef = env.SUPABASE_PROJECT_ID?.trim() || env.VITE_SUPABASE_PROJECT_ID?.trim();
  if (!projectRef) {
    throw new Error(
      "Missing required environment variable SUPABASE_PROJECT_ID (or VITE_SUPABASE_PROJECT_ID) for MCP server OAuth issuer.",
    );
  }
  return projectRef;
}

/**
 * Single consolidated server-only env lookup for MCP Supabase client creation.
 */
export function getMcpSupabaseEnv(env: Record<string, string | undefined> = process.env): {
  url: string;
  key: string;
} {
  const url = env.SUPABASE_URL?.trim() || env.VITE_SUPABASE_URL?.trim();
  const key =
    env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    env.SUPABASE_ANON_KEY?.trim() ||
    env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) {
    throw new Error(
      "Supabase URL or publishable key is not configured for MCP. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY).",
    );
  }
  return { url, key };
}

export function supabaseForUser(ctx: ToolContext) {
  const { url, key } = getMcpSupabaseEnv();
  return createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function errText(msg: string) {
  return { content: [{ type: "text" as const, text: msg }], isError: true };
}
