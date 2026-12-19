/**
 * Provider-agnostic AI chat adapter interface so the platform is not tightly
 * coupled to any single vendor SDK or gateway package.
 */
export type AiChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export interface AiChatRequest {
  messages: AiChatMessage[];
  model?: string;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface AiChatResponse {
  content: string;
  provider: string;
}

export interface AiChatProviderAdapter {
  readonly name: string;
  complete(request: AiChatRequest): Promise<AiChatResponse>;
}

/**
 * Creates a standard OpenAI-compatible HTTP chat adapter (works with OpenAI,
 * Lovable AI Gateway, OpenRouter, Groq, or self-hosted vLLM/Ollama endpoints).
 */
export function createOpenAiCompatibleAdapter(config: {
  name: string;
  endpointUrl: string;
  apiKey: string;
  defaultModel: string;
}): AiChatProviderAdapter {
  return {
    name: config.name,
    async complete(request) {
      const res = await fetch(config.endpointUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: request.model ?? config.defaultModel,
          messages: request.messages,
          ...(request.maxTokens ? { max_tokens: request.maxTokens } : {}),
        }),
        signal: request.signal,
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`${config.name} error (${res.status}): ${errText.slice(0, 300)}`);
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data?.choices?.[0]?.message?.content?.trim();
      if (!content) {
        throw new Error(`${config.name} returned an empty response.`);
      }
      return { content, provider: config.name };
    },
  };
}
