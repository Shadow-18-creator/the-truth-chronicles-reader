import { describe, expect, it } from "vitest";
import {
  createChapterReactionIdentity,
  verifyChapterReactionIdentity,
} from "@/lib/chapter-reaction-identity.server";

const TEST_SIGNING_MATERIAL = "unit-test-only-reaction-signing-material";

describe("chapter reaction identities", () => {
  it("verifies a server-issued visitor identity", async () => {
    const identity = await createChapterReactionIdentity(TEST_SIGNING_MATERIAL);

    await expect(verifyChapterReactionIdentity(TEST_SIGNING_MATERIAL, identity.token)).resolves.toBe(identity.actorId);
  });

  it("rejects modified or unsigned visitor identities", async () => {
    const identity = await createChapterReactionIdentity(TEST_SIGNING_MATERIAL);
    const changedToken = `${identity.token.slice(0, -1)}${identity.token.endsWith("0") ? "1" : "0"}`;

    await expect(verifyChapterReactionIdentity(TEST_SIGNING_MATERIAL, changedToken)).resolves.toBeNull();
    await expect(verifyChapterReactionIdentity(TEST_SIGNING_MATERIAL, "guest:someone-elses-id")).resolves.toBeNull();
  });

  it("keeps valid stored identities and replaces invalid ones", async () => {
    const first = await createChapterReactionIdentity(TEST_SIGNING_MATERIAL);
    const reused = await createChapterReactionIdentity(TEST_SIGNING_MATERIAL, first.token);
    const replaced = await createChapterReactionIdentity(TEST_SIGNING_MATERIAL, "guest:forged");

    expect(reused).toEqual(first);
    expect(replaced.actorId).not.toBe("guest:forged");
    expect(replaced.token).not.toBe("guest:forged");
  });
});