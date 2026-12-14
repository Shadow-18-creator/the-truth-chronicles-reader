import type { RoomIntegrationConfig } from "@/lib/room-integrations.server";

type RoomAiConfig =
  NonNullable<RoomIntegrationConfig["ai"]> | { provider: "lovable"; apiKey?: string };

export async function generateRoomReply(
  ai: RoomAiConfig,
  instructions: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  signal?: AbortSignal,
): Promise<string> {
  if (!ai.apiKey) throw new Error("This room has not configured an AI provider key.");

  const isGemini = ai.provider === "gemini";
  const isLovable = ai.provider === "lovable";
  const endpoint = isLovable
    ? "https://ai.gateway.lovable.dev/v1/chat/completions"
    : isGemini
      ? "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
      : "https://api.openai.com/v1/chat/completions";
  const response = await fetch(endpoint, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ai.apiKey}`,
    },
    body: JSON.stringify({
      model: isLovable ? "google/gemini-3.6-flash" : isGemini ? "gemini-2.0-flash" : "gpt-4o-mini",
      messages: [{ role: "system", content: instructions }, ...messages],
      max_tokens: 1200,
    }),
  });

  if (!response.ok) {
    console.error("Room AI provider request failed", ai.provider, response.status);
    throw new Error(
      response.status === 429
        ? "The room's AI provider is rate-limiting requests."
        : "The room's AI provider could not complete the request.",
    );
  }

  const body: unknown = await response.json();
  if (
    body == null ||
    typeof body !== "object" ||
    !("choices" in body) ||
    !Array.isArray(body.choices)
  ) {
    throw new Error("The room's AI provider returned an invalid response.");
  }

  const first = body.choices[0];
  if (
    first == null ||
    typeof first !== "object" ||
    !("message" in first) ||
    first.message == null ||
    typeof first.message !== "object" ||
    !("content" in first.message) ||
    typeof first.message.content !== "string"
  ) {
    throw new Error("The room's AI provider returned no reply.");
  }
  return first.message.content;
}
