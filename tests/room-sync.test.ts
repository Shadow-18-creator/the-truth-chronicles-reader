import { describe, expect, it } from "vitest";
import {
  computeHmacSignature,
  generateWebhookSecret,
  mapPublishedChaptersForSync,
  verifySyncWebhookSignature,
} from "@/lib/room-sync.server";

describe("Sanctuary Author -> Main DB sync & HMAC verification", () => {
  it("generates 48-char hex webhook secrets", () => {
    const s1 = generateWebhookSecret();
    const s2 = generateWebhookSecret();
    expect(s1).toMatch(/^[0-9a-f]{48}$/);
    expect(s1).not.toBe(s2);
  });

  it("verifies HMAC-SHA256 webhook signatures and rejects tampered payloads", async () => {
    const secret = generateWebhookSecret();
    const payload = JSON.stringify({ table: "chapters", type: "UPDATE" });
    const sig = await computeHmacSignature(payload, secret);

    expect(await verifySyncWebhookSignature(payload, sig, secret)).toBe(true);
    expect(await verifySyncWebhookSignature(payload, `sha256=${sig}`, secret)).toBe(true);
    expect(await verifySyncWebhookSignature(payload + " ", sig, secret)).toBe(false);
    expect(await verifySyncWebhookSignature(payload, sig, "wrong-secret")).toBe(false);
    expect(await verifySyncWebhookSignature(payload, null, secret)).toBe(false);
  });

  it("filters out unpublished drafts during Author -> Main DB chapter sync", () => {
    const roomId = "12345678-1234-1234-1234-1234567890ab";
    const rows = [
      {
        id: "ch-1",
        number: 1,
        slug: "the-mirror",
        title: "The Mirror",
        summary: "Published summary",
        content: "Published body",
        published_at: "2026-12-01T00:00:00Z",
      },
      {
        id: "ch-2",
        number: 2,
        slug: "secret-draft",
        title: "Secret Draft",
        summary: "Draft summary",
        content: "Unpublished draft body",
        published_at: null,
      },
    ];

    const synced = mapPublishedChaptersForSync(rows, roomId);
    expect(synced).toHaveLength(1);
    expect(synced[0].source_chapter_id).toBe("ch-1");
    expect(synced[0].room_id).toBe(roomId);
    expect(synced[0].slug).toBe("12345678-the-mirror");
  });
});
