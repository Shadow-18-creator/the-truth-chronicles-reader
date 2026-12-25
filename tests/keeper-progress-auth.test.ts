import { describe, expect, it } from "vitest";
import {
  createKeeperProgressToken,
  isPublishedProgressChapter,
  resolveGuestKeeperProgressIdentity,
  verifyKeeperProgressToken,
} from "@/lib/keeper-progress.server";

describe("Keeper progress identity boundary", () => {
  const secret = "test-only-keeper-signing-key-that-is-long-enough";

  it("accepts a valid server-signed token and resolves only its identity", async () => {
    const token = await createKeeperProgressToken(secret);
    const identity = await resolveGuestKeeperProgressIdentity(secret, token);
    const visitorId = await verifyKeeperProgressToken(secret, token);

    expect(identity.readerKey).toBe(`visitor:${visitorId}`);
    expect(identity.progressToken).toBeUndefined();
  });

  it("does not trust caller-selected UUIDs or tampered tokens", async () => {
    const callerChosenId = "87b330e9-dcb3-4a28-a74e-9ab6c4331234";
    const forged = await resolveGuestKeeperProgressIdentity(secret, callerChosenId);
    const validToken = await createKeeperProgressToken(secret);
    const [visitorId, signature] = validToken.split(".");
    const changedSignature = signature?.endsWith("0")
      ? `${signature.slice(0, -1)}1`
      : `${signature?.slice(0, -1)}0`;
    const tampered = visitorId && changedSignature ? `${visitorId}.${changedSignature}` : null;
    const rejected = await resolveGuestKeeperProgressIdentity(secret, tampered);

    expect(forged.readerKey).not.toBe(`visitor:${callerChosenId}`);
    expect(forged.progressToken).toBeTruthy();
    expect(rejected.readerKey).not.toBe(`visitor:${visitorId}`);
    expect(await verifyKeeperProgressToken("a-different-secret", validToken)).toBeNull();
  });

  it("fails closed when no signing secret is configured", async () => {
    await expect(resolveGuestKeeperProgressIdentity(null, null)).resolves.toEqual({
      readerKey: null,
    });
  });

  it("accepts progress only for the matching published chapter and number", () => {
    const published = {
      id: "chapter-1",
      number: 1,
      published_at: "2026-01-01T00:00:00.000Z",
    };
    expect(isPublishedProgressChapter(published, "chapter-1", 1)).toBe(true);
    expect(isPublishedProgressChapter(published, "chapter-2", 1)).toBe(false);
    expect(isPublishedProgressChapter(published, "chapter-1", 2)).toBe(false);
    expect(isPublishedProgressChapter({ ...published, published_at: null }, "chapter-1", 1)).toBe(
      false,
    );
  });
});
