// Shared settings for The Keeper, the public reader companion.
export const KEEPER_DAILY_LIMIT = 50;
export const KEEPER_NAME = "The Keeper";
export const KEEPER_ANONYMOUS_BURST_LIMIT = 8;
export const KEEPER_IP_BURST_LIMIT = 40;
export const KEEPER_IP_DAILY_LIMIT = 300;

export function isKeeperVisitorId(value: string | null): value is string {
  return (
    value !== null &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

/**
 * Resolves a rate-limit bucket key for The Keeper.
 * Never collapses unidentified visitors into a single shared bucket: returns `null`
 * when neither a trusted network identity nor a valid visitor UUID is available.
 */
export function getKeeperVisitorRateLimitKey(
  visitorId: string | null,
  networkKey: string | null,
): string | null {
  if (!networkKey) {
    return isKeeperVisitorId(visitorId) ? `keeper_session_${visitorId.toLowerCase()}` : null;
  }
  return isKeeperVisitorId(visitorId) ? `keeper_visitor_${visitorId.toLowerCase()}` : networkKey;
}

/**
 * Extracts the client IP from standard proxy headers in priority order
 * (`cf-connecting-ip`, `true-client-ip`, `x-real-ip`, `x-forwarded-for`).
 */
export function getClientIpFromRequest(request: Request): string | null {
  const direct =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("true-client-ip") ||
    request.headers.get("x-real-ip");
  if (direct?.trim()) return direct.trim();

  const forwarded = request.headers.get("x-forwarded-for");
  if (!forwarded) return null;
  const first = forwarded.split(",")[0]?.trim();
  return first || null;
}

export async function getKeeperIpRateLimitKey(ipAddress: string | null): Promise<string | null> {
  const address = ipAddress?.trim();
  if (!address) return null;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(address));
  const hash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `keeper_ip_${hash}`;
}
