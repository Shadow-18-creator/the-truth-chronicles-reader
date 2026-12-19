import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateRoomReply } from "@/lib/room-ai.server";

type ChatMessage = { role: "user" | "assistant"; content: string };

const originalFetch = globalThis.fetch;

const INSTRUCTIONS = "You are the Keeper of the sanctuary. Stay in character.";

const MESSAGES: ChatMessage[] = [
  { role: "user", content: "Who is the boy who saw the truth?" },
  { role: "assistant", content: "He is the one who kept his eyes open." },
  { role: "user", content: "Why does that matter?" },
];

/** Replaces global fetch with a stub that answers with `payload` and records the request. */
function mockFetch(payload: unknown, status = 200) {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    Response.json(payload, { status }),
  );
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

function requestBody(fetchMock: ReturnType<typeof mockFetch>, call = 0) {
  const init = fetchMock.mock.calls[call]?.[1];
  return JSON.parse(String(init?.body)) as {
    model: string;
    messages: Array<{ role: string; content: string }>;
    max_tokens: number;
  };
}

function reply(content: string) {
  return { choices: [{ message: { role: "assistant", content } }] };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("generateRoomReply providers", () => {
  it("calls the Lovable gateway with its own model and returns the reply", async () => {
    const fetchMock = mockFetch(reply("The truth is a door, not a destination."));

    const result = await generateRoomReply(
      { provider: "lovable", apiKey: "lovable-key" },
      INSTRUCTIONS,
      MESSAGES,
    );

    expect(result).toBe("The truth is a door, not a destination.");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://ai.gateway.lovable.dev/v1/chat/completions");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer lovable-key",
    });

    const body = requestBody(fetchMock);
    expect(body.model).toBe("google/gemini-3.6-flash");
    expect(body.max_tokens).toBe(1200);
    expect(body.messages[0]).toEqual({ role: "system", content: INSTRUCTIONS });
    expect(body.messages.slice(1)).toEqual(MESSAGES);
  });

  it("calls the OpenAI endpoint with gpt-4o-mini", async () => {
    const fetchMock = mockFetch(reply("A quiet answer."));

    const result = await generateRoomReply(
      { provider: "openai", apiKey: "sk-openai-test" },
      INSTRUCTIONS,
      MESSAGES,
    );

    expect(result).toBe("A quiet answer.");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer sk-openai-test" });
    expect(requestBody(fetchMock).model).toBe("gpt-4o-mini");
  });

  it("calls the Gemini compatibility endpoint with gemini-2.0-flash", async () => {
    const fetchMock = mockFetch(reply("The archive remembers."));

    const result = await generateRoomReply(
      { provider: "gemini", apiKey: "gemini-key" },
      INSTRUCTIONS,
      MESSAGES,
    );

    expect(result).toBe("The archive remembers.");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer gemini-key" });
    expect(requestBody(fetchMock).model).toBe("gemini-2.0-flash");
  });

  it("prefixes every provider call with the room instructions", async () => {
    const fetchMock = mockFetch(reply("ok"));

    await generateRoomReply({ provider: "openai", apiKey: "sk-test" }, INSTRUCTIONS, []);

    const body = requestBody(fetchMock);
    expect(body.messages).toEqual([{ role: "system", content: INSTRUCTIONS }]);
  });

  it("forwards the abort signal to fetch", async () => {
    const fetchMock = mockFetch(reply("cancelled later"));
    const controller = new AbortController();

    await generateRoomReply(
      { provider: "openai", apiKey: "sk-test" },
      INSTRUCTIONS,
      MESSAGES,
      controller.signal,
    );

    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(controller.signal);
  });
});

describe("generateRoomReply missing keys", () => {
  it("rejects when the provider key is absent and never calls fetch", async () => {
    const fetchMock = mockFetch(reply("unused"));

    await expect(generateRoomReply({ provider: "openai" }, INSTRUCTIONS, MESSAGES)).rejects.toThrow(
      "This room has not configured an AI provider key.",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("treats an empty provider key as missing", async () => {
    const fetchMock = mockFetch(reply("unused"));

    await expect(
      generateRoomReply({ provider: "lovable", apiKey: "" }, INSTRUCTIONS, MESSAGES),
    ).rejects.toThrow("This room has not configured an AI provider key.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("treats a missing Gemini key as missing", async () => {
    const fetchMock = mockFetch(reply("unused"));

    await expect(generateRoomReply({ provider: "gemini" }, INSTRUCTIONS, MESSAGES)).rejects.toThrow(
      "This room has not configured an AI provider key.",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("generateRoomReply error handling", () => {
  it("maps 429 responses to a rate-limit error and logs the provider status", async () => {
    mockFetch({ error: "rate limited" }, 429);

    await expect(
      generateRoomReply({ provider: "openai", apiKey: "sk-test" }, INSTRUCTIONS, MESSAGES),
    ).rejects.toThrow("The room's AI provider is rate-limiting requests.");
    expect(console.error).toHaveBeenCalledWith("Room AI provider request failed", "openai", 429);
  });

  it("maps other non-OK responses to a generic provider error", async () => {
    mockFetch({ error: "boom" }, 500);

    await expect(
      generateRoomReply({ provider: "gemini", apiKey: "gemini-key" }, INSTRUCTIONS, MESSAGES),
    ).rejects.toThrow("The room's AI provider could not complete the request.");
    expect(console.error).toHaveBeenCalledWith("Room AI provider request failed", "gemini", 500);
  });

  it("rejects responses without a choices array", async () => {
    mockFetch({ id: "chatcmpl-1", object: "chat.completion" });

    await expect(
      generateRoomReply({ provider: "openai", apiKey: "sk-test" }, INSTRUCTIONS, MESSAGES),
    ).rejects.toThrow("The room's AI provider returned an invalid response.");
  });

  it("rejects a null response body", async () => {
    mockFetch(null);

    await expect(
      generateRoomReply({ provider: "lovable", apiKey: "lovable-key" }, INSTRUCTIONS, MESSAGES),
    ).rejects.toThrow("The room's AI provider returned an invalid response.");
  });

  it("rejects an empty choices array", async () => {
    mockFetch({ choices: [] });

    await expect(
      generateRoomReply({ provider: "openai", apiKey: "sk-test" }, INSTRUCTIONS, MESSAGES),
    ).rejects.toThrow("The room's AI provider returned no reply.");
  });

  it("rejects a choice without message content", async () => {
    mockFetch({ choices: [{ message: {} }] });

    await expect(
      generateRoomReply({ provider: "gemini", apiKey: "gemini-key" }, INSTRUCTIONS, MESSAGES),
    ).rejects.toThrow("The room's AI provider returned no reply.");
  });

  it("rejects a non-string message content", async () => {
    mockFetch({ choices: [{ message: { content: 42 } }] });

    await expect(
      generateRoomReply({ provider: "openai", apiKey: "sk-test" }, INSTRUCTIONS, MESSAGES),
    ).rejects.toThrow("The room's AI provider returned no reply.");
  });
});
