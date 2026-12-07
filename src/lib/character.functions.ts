import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireCharacterAdministrator } from "@/lib/character-authorization";
import type { CompiledCharacter } from "@/lib/character-store.server";

export type { CompiledCharacter } from "@/lib/character-store.server";

export interface SavePersonaInput {
  character_id: string;
  character_name: string;
  raw_personality: string;
  event_context: string;
  voice_id?: string;
  gemini_api_key?: string;
}

export interface ChatCharacterInput {
  character_id: string;
  user_query: string;
  gemini_api_key?: string;
}

export interface SavePersonaResult {
  success: boolean;
  character_id: string;
  character_name: string;
  compiled_system_prompt: string;
  deployment_status: string;
  voice_id?: string;
  error?: string;
}

export interface ChatCharacterResult {
  success: boolean;
  reply: string;
  character_id: string;
  notFound?: boolean;
  rateLimited?: boolean;
  remaining?: number;
  error?: string;
}

const CHARACTER_CHAT_DAILY_LIMIT = 5;
const CHARACTER_CHAT_BURST_LIMIT = 5;

async function getCharacterRateLimitActor(
  request?: Request
): Promise<{ key: string; isAdmin: boolean }> {
  if (!request) return { key: "char_anon", isAdmin: false };

  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice("Bearer ".length).trim();
    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const publishableKey =
      process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

    if (token && url && publishableKey) {
      try {
        const { createClient } = await import("@supabase/supabase-js");
        const authClient = createClient(url, publishableKey, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: userData } = await authClient.auth.getUser(token);
        const userId = userData?.user?.id;
        if (userId) {
          const { data: isAdmin } = await authClient.rpc("has_role", {
            _user_id: userId,
            _role: "admin",
          });
          return { key: `char_user_${userId}`, isAdmin: isAdmin === true };
        }
      } catch {
        // Fallback to IP-based key
      }
    }
  }

  const rawIp =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "";
  if (rawIp) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(rawIp)
    );
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return { key: `char_ip_${hex.slice(0, 32)}`, isAdmin: false };
  }

  return { key: "char_anon", isAdmin: false };
}

async function enforceCharacterChatRateLimit(
  request?: Request
): Promise<{ allowed: boolean; remaining: number; error?: string }> {
  const { key, isAdmin } = await getCharacterRateLimitActor(request);
  if (isAdmin) {
    return { allowed: true, remaining: 999 };
  }

  const { checkRateLimit } = await import("@/lib/rate-limit.server");
  const burst = await checkRateLimit(key, "character_chat_burst", CHARACTER_CHAT_BURST_LIMIT, 1);
  if (!burst.allowed) {
    return {
      allowed: false,
      remaining: CHARACTER_CHAT_DAILY_LIMIT,
      error: "Too many messages too quickly — pause a moment before speaking again.",
    };
  }

  const daily = await checkRateLimit(key, "character_chat_daily", CHARACTER_CHAT_DAILY_LIMIT, 1440);
  if (!daily.allowed) {
    return {
      allowed: false,
      remaining: 0,
      error: "Daily limit reached (5/5). Your communion energy replenishes tomorrow.",
    };
  }

  return { allowed: true, remaining: daily.remaining };
}

const PERSONA_COMPILER_SYSTEM_PROMPT =
  'You are a master narrative architect. Summarize the provided character notes and event context into a strict, second-person system prompt of under 250 words that starts with "You are...". It must define the character\'s personality traits, speech tone, world rules, and boundaries. Output only the system prompt text.';

const LOVABLE_GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const LOVABLE_MODEL = "google/gemini-3.6-flash";

/**
 * Calls Lovable Cloud AI Gateway (powered by LOVABLE_API_KEY).
 */
async function callLovableCloudGateway(
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const apiKey = process.env.LOVABLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("LOVABLE_API_KEY is not configured in this environment.");
  }

  const res = await fetch(LOVABLE_GATEWAY_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: LOVABLE_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    if (res.status === 429) {
      throw new Error("Lovable Cloud AI rate limit reached — please try again in a moment.");
    }
    if (res.status === 402) {
      throw new Error("Lovable Cloud AI credits exhausted. Please top up credits in Lovable.");
    }
    throw new Error(`Lovable Cloud AI error (${res.status}): ${errText || "Service unavailable"}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json?.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error("No output received from Lovable Cloud AI.");
  }
  return content;
}

/**
 * Direct Gemini BYOK helper (used only when a personal Gemini API key is supplied and Lovable Cloud is unavailable).
 */
async function callDirectGemini(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: userPrompt }],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API returned status ${res.status}: ${errText}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!text) throw new Error("No output received from Gemini.");
  return text;
}

export async function postToN8n(
  primaryUrl: string,
  payload: unknown
): Promise<{ response: Response; text: string }> {
  let response = await fetch(primaryUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  let text = await response.text();

  // If 404 with n8n unregistered webhook message, automatically try alternative (test <-> prod)
  if (response.status === 404 && text.includes("The requested webhook")) {
    let altUrl: string | null = null;
    if (primaryUrl.includes("/webhook-test/")) {
      altUrl = primaryUrl.replace("/webhook-test/", "/webhook/");
    } else if (primaryUrl.includes("/webhook/")) {
      altUrl = primaryUrl.replace("/webhook/", "/webhook-test/");
    }

    if (altUrl) {
      try {
        const altResponse = await fetch(altUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const altText = await altResponse.text();
        if (
          altResponse.ok ||
          (!altText.includes("The requested webhook") && altResponse.status !== 404)
        ) {
          response = altResponse;
          text = altText;
        }
      } catch {
        // retain original response
      }
    }
  }

  return { response, text };
}

/**
 * Shared server-side implementation for compiling & deploying a character persona.
 * Tries n8n webhook when configured, then executes via Lovable Cloud AI Gateway (with optional BYOK Gemini fallback).
 */
export async function saveCharacterPersonaCore(
  data: SavePersonaInput
): Promise<SavePersonaResult> {
  const webhookUrl = process.env.N8N_SAVE_PERSONA_URL?.trim();
  const byokGeminiKey = data.gemini_api_key?.trim() || "";
  const envGeminiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const geminiApiKey = byokGeminiKey || envGeminiKey;
  const hasLovableCloud = Boolean(process.env.LOVABLE_API_KEY?.trim());

  const payload = {
    gemini_api_key: geminiApiKey,
    character_id: data.character_id.trim().toLowerCase(),
    character_name: data.character_name.trim(),
    raw_personality: data.raw_personality.trim(),
    event_context: data.event_context.trim(),
  };

  let compiledPrompt = "";
  let status = "deployed";

  // 1. Try n8n webhook if configured and a Gemini key is available for its workflow node
  if (webhookUrl && geminiApiKey) {
    try {
      const { response, text: rawText } = await postToN8n(webhookUrl, payload);
      if (response.ok) {
        let resData: any;
        try {
          resData = JSON.parse(rawText);
        } catch {
          resData = { compiled_system_prompt: rawText };
        }

        const parsedItem = Array.isArray(resData) ? resData[0] : resData;
        compiledPrompt =
          parsedItem?.compiled_system_prompt ||
          parsedItem?.prompt ||
          parsedItem?.system_prompt ||
          parsedItem?.output ||
          (typeof parsedItem === "string" ? parsedItem : rawText);

        status = parsedItem?.status || parsedItem?.deployment_status || "deployed";
      } else {
        console.warn(
          `n8n webhook returned status ${response.status}. Switching to Lovable Cloud AI.`
        );
      }
    } catch (n8nErr) {
      console.warn("n8n webhook unreachable, switching to Lovable Cloud AI:", n8nErr);
    }
  }

  // 2. Primary cloud engine: Lovable Cloud AI Gateway
  if (!compiledPrompt) {
    const userPrompt = `Raw personality notes:\n${payload.raw_personality}\n\nEvent context:\n${payload.event_context}`;

    if (hasLovableCloud) {
      compiledPrompt = await callLovableCloudGateway(
        PERSONA_COMPILER_SYSTEM_PROMPT,
        userPrompt
      );
      status = "deployed (lovable cloud)";
    } else if (geminiApiKey) {
      compiledPrompt = await callDirectGemini(
        geminiApiKey,
        PERSONA_COMPILER_SYSTEM_PROMPT,
        userPrompt
      );
      status = "deployed";
    } else {
      throw new Error(
        "Lovable Cloud AI (LOVABLE_API_KEY) is not configured in this environment. Publish/run on Lovable Cloud or enter a personal Gemini API key."
      );
    }
  }

  // Persist character permanently in Lovable Cloud (Supabase) + local store
  const { DEFAULT_CHARACTER_VOICE_ID, saveCompiledCharacterAsync } = await import(
    "@/lib/character-store.server"
  );
  const voiceId = data.voice_id?.trim() || DEFAULT_CHARACTER_VOICE_ID;

  await saveCompiledCharacterAsync({
    character_id: payload.character_id,
    character_name: payload.character_name,
    raw_personality: payload.raw_personality,
    event_context: payload.event_context,
    compiled_system_prompt: compiledPrompt,
    deployment_status: status,
    voice_id: voiceId,
    updated_at: new Date().toISOString(),
  });

  return {
    success: true,
    character_id: payload.character_id,
    character_name: payload.character_name,
    compiled_system_prompt: compiledPrompt,
    deployment_status: status,
    voice_id: voiceId,
  };
}

/**
 * Shared server-side implementation for chatting with a compiled character.
 * Tries n8n webhook when configured, then executes via Lovable Cloud AI Gateway (with optional BYOK Gemini fallback).
 */
export async function chatWithCharacterCore(
  data: ChatCharacterInput,
  request?: Request
): Promise<ChatCharacterResult> {
  const rateCheck = await enforceCharacterChatRateLimit(request);
  if (!rateCheck.allowed) {
    return {
      success: false,
      rateLimited: true,
      remaining: rateCheck.remaining,
      character_id: data.character_id.trim().toLowerCase(),
      reply: rateCheck.error || "Daily limit reached (5/5). Your communion energy replenishes tomorrow.",
      error: rateCheck.error,
    };
  }

  const webhookUrl = process.env.N8N_CHAT_CHARACTER_URL?.trim();
  const byokGeminiKey = data.gemini_api_key?.trim() || "";
  const envGeminiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const geminiApiKey = byokGeminiKey || envGeminiKey;
  const hasLovableCloud = Boolean(process.env.LOVABLE_API_KEY?.trim());

  const payload = {
    gemini_api_key: geminiApiKey,
    character_id: data.character_id.trim().toLowerCase(),
    user_query: data.user_query.trim(),
  };

  let reply = "";
  let isNotFound = false;

  // 1. Try n8n webhook if configured and a Gemini key is available
  if (webhookUrl && geminiApiKey) {
    try {
      const { response, text: rawText } = await postToN8n(webhookUrl, payload);

      if (response.status === 404) {
        if (!rawText.includes("not registered")) {
          isNotFound = true;
        }
      } else if (response.ok) {
        let resData: any;
        try {
          resData = JSON.parse(rawText);
        } catch {
          resData = { reply: rawText };
        }

        const parsedItem = Array.isArray(resData) ? resData[0] : resData;
        reply =
          parsedItem?.reply ||
          parsedItem?.output ||
          parsedItem?.response ||
          parsedItem?.text ||
          parsedItem?.message ||
          (typeof parsedItem === "string" ? parsedItem : rawText);
      }
    } catch (n8nErr) {
      console.warn("n8n chat webhook unreachable, switching to Lovable Cloud AI:", n8nErr);
    }
  }

  if (isNotFound) {
    return {
      success: false,
      notFound: true,
      character_id: payload.character_id,
      reply: `Character "${payload.character_id}" has not been compiled into this sanctuary yet. The author must first compile their persona in the Scriptorium.`,
    };
  }

  // 2. Primary cloud engine: Lovable Cloud AI Gateway
  if (!reply) {
    const { getCompiledCharacterAsync } = await import("@/lib/character-store.server");
    const character = await getCompiledCharacterAsync(payload.character_id);
    if (!character || !character.compiled_system_prompt) {
      return {
        success: false,
        notFound: true,
        character_id: payload.character_id,
        reply: `Character "${payload.character_id}" has not been compiled yet. Please compile this persona in the Scriptorium first.`,
      };
    }

    if (hasLovableCloud) {
      reply = await callLovableCloudGateway(
        character.compiled_system_prompt,
        payload.user_query
      );
    } else if (geminiApiKey) {
      reply = await callDirectGemini(
        geminiApiKey,
        character.compiled_system_prompt,
        payload.user_query
      );
    } else {
      throw new Error(
        "Lovable Cloud AI (LOVABLE_API_KEY) is not configured in this environment. Publish/run on Lovable Cloud or enter a personal Gemini API key."
      );
    }
  }

  return {
    success: true,
    character_id: payload.character_id,
    reply: reply || "…",
    remaining: rateCheck.remaining,
  };
}

/**
 * Task 1: Server Function to compile and save character persona.
 */
export const saveCharacterPersona = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: SavePersonaInput) => {
    if (!input.character_id?.trim()) throw new Error("Character ID is required.");
    if (!input.character_name?.trim()) throw new Error("Character Name is required.");
    if (!input.raw_personality?.trim()) throw new Error("Raw Personality is required.");
    if (!input.event_context?.trim()) throw new Error("Event Context is required.");
    return input;
  })
  .handler(async ({ data, context }): Promise<SavePersonaResult> => {
    await requireCharacterAdministrator(context.userId, async (userId) => {
      const { data: isAdmin, error } = await context.supabase.rpc("has_role", {
        _user_id: userId,
        _role: "admin",
      });
      return !error && isAdmin === true;
    });

    const { checkRateLimit } = await import("@/lib/rate-limit.server");
    const compileRate = await checkRateLimit(context.userId, "character_persona_compile", 15, 1);
    if (!compileRate.allowed) {
      throw new Error("Compiling too rapidly — please wait a minute before saving another persona.");
    }

    return saveCharacterPersonaCore(data);
  });

/**
 * Task 2: Server Function to chat with an in-character AI agent.
 */
export const chatWithCharacter = createServerFn({ method: "POST" })
  .validator((input: ChatCharacterInput) => {
    if (!input.character_id?.trim()) throw new Error("Character ID is required.");
    if (!input.user_query?.trim()) throw new Error("Query is required.");
    return input;
  })
  .handler(async ({ data }): Promise<ChatCharacterResult> => {
    const { getRequest } = await import("@tanstack/react-start/server");
    let request: Request | undefined;
    try {
      request = getRequest();
    } catch {
      request = undefined;
    }
    return chatWithCharacterCore(data, request);
  });

/**
 * Helper to fetch all available compiled characters from Lovable Cloud / server store.
 */
export const getAvailableCharacters = createServerFn({ method: "GET" }).handler(
  async (): Promise<CompiledCharacter[]> => {
    const { getCompiledCharactersAsync } = await import("@/lib/character-store.server");
    return getCompiledCharactersAsync();
  }
);
