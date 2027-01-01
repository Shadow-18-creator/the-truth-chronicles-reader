export type PoolerAnalysis = {
  valid: boolean;
  isPooled: boolean;
  port: string | null;
  recommendedUrl: string | null;
  note: string;
};

/**
 * Inspects a Postgres connection string and recommends Supabase Transaction Pooler
 * (port 6543) for serverless/edge deployments so traffic bursts never exhaust
 * direct port 5432 connections. Never logs or prints credentials.
 */
export function analyzeSupabasePoolerUrl(rawUrl: string | null | undefined): PoolerAnalysis {
  const trimmed = rawUrl?.trim() ?? "";
  if (!trimmed) {
    return {
      valid: false,
      isPooled: false,
      port: null,
      recommendedUrl: null,
      note: "Missing database connection URL.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      isPooled: false,
      port: null,
      recommendedUrl: null,
      note: "Invalid URL format.",
    };
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    return {
      valid: false,
      isPooled: false,
      port: null,
      recommendedUrl: null,
      note: "Expected a postgres:// or postgresql:// connection URL.",
    };
  }

  const effectivePort = parsed.port || "5432";
  if (effectivePort === "6543") {
    return {
      valid: true,
      isPooled: true,
      port: "6543",
      recommendedUrl: trimmed,
      note: "Already using Supabase Transaction Pooler (port 6543).",
    };
  }

  const pooled = new URL(parsed.toString());
  pooled.port = "6543";
  if (!pooled.searchParams.has("pgbouncer")) {
    pooled.searchParams.set("pgbouncer", "true");
  }

  return {
    valid: true,
    isPooled: false,
    port: effectivePort,
    recommendedUrl: pooled.toString(),
    note: "Switch from direct port 5432 to Transaction Pooler port 6543 for serverless/edge bursts.",
  };
}
