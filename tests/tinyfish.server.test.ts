import { afterEach, describe, expect, it, vi } from "vitest";

let plan = { research: true, topic: "fiction dialogue writing techniques" };
const planner = vi.fn(async () => ({
  output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(plan) }] }],
}));

vi.mock("@lovable.dev/ai-gateway", () => ({ generateResponse: planner }));

const { researchPublicWeb, runPublicResearch, TinyFishError } =
  await import("@/lib/tinyfish.server");

const originalFetch = globalThis.fetch;
const originalKey = process.env.TINYFISH_API_KEY;

afterEach(() => {
  globalThis.fetch = originalFetch;
  process.env.TINYFISH_API_KEY = originalKey;
  plan = { research: true, topic: "fiction dialogue writing techniques" };
  planner.mockClear();
});

describe("TinyFish public research boundaries", () => {
  it("sends only the abstract public topic, not private text, to TinyFish", async () => {
    process.env.TINYFISH_API_KEY = "test-only-credential";
    const requests: string[] = [];
    globalThis.fetch = vi.fn(async (_input, init) => {
      requests.push(String(init?.body));
      return Response.json({
        status: "COMPLETED",
        result: { summary: "Use dialogue with subtext.", sources: [] },
      });
    }) as typeof fetch;

    const result = await researchPublicWeb(
      "Research dialogue techniques for my secret character Zorvathi.",
    );
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("fiction dialogue writing techniques");
    expect(requests[0]).not.toContain("Zorvathi");
    expect(result).toContain("NOT story canon");
  });

  it("does not start a TinyFish run for ordinary story questions", async () => {
    plan = { research: false, topic: "" };
    const fetchMock = vi.fn(async () => Response.json({}));
    globalThis.fetch = fetchMock as typeof fetch;

    expect(await researchPublicWeb("Who is the main character?")).toBe("");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects links, credentials, and control characters returned by the planner", async () => {
    const fetchMock = vi.fn(async () => Response.json({}));
    globalThis.fetch = fetchMock as typeof fetch;

    plan = { research: true, topic: "https://private.example/?key=sk-secret" };
    expect(await researchPublicWeb("Research this topic")).toBe("");

    plan = { research: true, topic: "bad\u0007topic" };
    expect(await researchPublicWeb("Research this topic")).toBe("");

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("preserves provider status and redacts the credential from failure details", async () => {
    process.env.TINYFISH_API_KEY = "test-only-credential";
    globalThis.fetch = vi.fn(
      async () => new Response("Invalid test-only-credential", { status: 401 }),
    ) as typeof fetch;

    await expect(runPublicResearch("public writing craft")).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(TinyFishError);
      const tfErr = error as InstanceType<typeof TinyFishError>;
      expect(tfErr.status).toBe(401);
      expect(tfErr.detail).toBe("Invalid [redacted]");
      return true;
    });
  });

  it("treats failed automation status as an error", async () => {
    process.env.TINYFISH_API_KEY = "test-only-credential";
    globalThis.fetch = vi.fn(async () =>
      Response.json({ status: "FAILED", result: null, error: { message: "Task failed" } }),
    ) as typeof fetch;

    await expect(runPublicResearch("public writing craft")).rejects.toThrow("Task failed");
  });
});
