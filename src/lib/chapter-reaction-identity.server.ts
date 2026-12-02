const ACTOR_ID_PATTERN = /^guest:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNATURE_PATTERN = /^[0-9a-f]{64}$/i;

export interface ChapterReactionIdentity {
  actorId: string;
  token: string;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function fromHex(value: string): ArrayBuffer {
  const buffer = new ArrayBuffer(value.length / 2);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < value.length; index += 2) {
    bytes[index / 2] = Number.parseInt(value.slice(index, index + 2), 16);
  }
  return buffer;
}

async function importSigningKey(secret: string): Promise<CryptoKey> {
  if (secret.length < 32) throw new Error("Reaction identity signing is unavailable.");
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/** Issues a tamper-resistant visitor identity for anonymous chapter reactions. */
export async function createChapterReactionIdentity(
  secret: string,
  existingToken?: string,
): Promise<ChapterReactionIdentity> {
  if (existingToken) {
    const actorId = await verifyChapterReactionIdentity(secret, existingToken);
    if (actorId) return { actorId, token: existingToken };
  }

  const actorId = `guest:${crypto.randomUUID()}`;
  const key = await importSigningKey(secret);
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(actorId)),
  );
  return { actorId, token: `${actorId}.${toHex(signature)}` };
}

/** Returns the server-issued visitor ID only when its signature is valid. */
export async function verifyChapterReactionIdentity(
  secret: string,
  token: string,
): Promise<string | null> {
  if (token.length > 160) return null;
  const separator = token.lastIndexOf(".");
  if (separator <= 0) return null;

  const actorId = token.slice(0, separator);
  const signatureHex = token.slice(separator + 1);
  if (!ACTOR_ID_PATTERN.test(actorId) || !SIGNATURE_PATTERN.test(signatureHex)) return null;

  try {
    const key = await importSigningKey(secret);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromHex(signatureHex),
      new TextEncoder().encode(actorId),
    );
    return valid ? actorId : null;
  } catch {
    return null;
  }
}