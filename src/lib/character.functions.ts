import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  buildCharacterChatSystemPrompt,
  characterChatInputSchema,
  isSanctuaryPublished,
} from "@/lib/character-chat-security";
import { requireCharacterAdministrator } from "@/lib/character-authorization";
import type { CompiledCharacter } from "@/lib/character-store.server";
import { asRoomPlatformClient } from "@/lib/room-database.types";

export type { CompiledCharacter, PublicCharacter } from "@/lib/character-store.server";

export interface SavePersonaInput {
  character_id: string;
  character_name: string;
  raw_personality: string;
  event_context: string;
  roomSlug?: string;
  avatar_url?: string | null;
}

export interface ChatCharacterInput {
  character_id: string;
  user_query: string;
  roomSlug?: string;
}

export interface SavePersonaResult {
  success: boolean;
  character_id: string;
  character_name: string;
  compiled_system_prompt: string;
  deployment_status: string;
  avatar_url?: string | null;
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
  request?: Request,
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
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawIp));
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return { key: `char_ip_${hex.slice(0, 32)}`, isAdmin: false };
  }

  return { key: "char_anon", isAdmin: false };
}

async function enforceCharacterChatRateLimit(
  request?: Request,
): Promise<{ allowed: boolean; remaining: number; error?: string }> {
  const { key, isAdmin } = await getCharacterRateLimitActor(request);
  if (isAdmin) {
    return { allowed: true, remaining: 999 };
  }

  try {
    const { checkRateLimit } = await import("@/lib/rate-limit.server");
    const burst = await checkRateLimit(key, "character_chat_burst", CHARACTER_CHAT_BURST_LIMIT, 1);
    if (!burst.allowed) {
      return {
        allowed: false,
        remaining: CHARACTER_CHAT_DAILY_LIMIT,
        error: "Too many messages too quickly — pause a moment before speaking again.",
      };
    }

    const daily = await checkRateLimit(
      key,
      "character_chat_daily",
      CHARACTER_CHAT_DAILY_LIMIT,
      1440,
    );
    if (!daily.allowed) {
      return {
        allowed: false,
        remaining: 0,
        error: "Daily limit reached (5/5). Your communion energy replenishes tomorrow.",
      };
    }

    return { allowed: true, remaining: daily.remaining };
  } catch (err) {
    console.error("Character chat rate limit check failed (failing closed):", err);
    return {
      allowed: false,
      remaining: 0,
      error: "Character communion is temporarily unavailable. Please try again shortly.",
    };
  }
}

const PERSONA_COMPILER_SYSTEM_PROMPT =
  'You are a master narrative architect. Summarize the provided character notes and event context into a strict, second-person system prompt of under 250 words that starts with "You are...". It must define the character\'s personality traits, speech tone, world rules, and boundaries. Output only the system prompt text.';

const LOVABLE_GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const LOVABLE_MODEL = "google/gemini-3.6-flash";

async function callLovableCloudGateway(systemPrompt: string, userPrompt: string): Promise<string> {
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
      max_tokens: 600,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Gateway error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const reply = data?.choices?.[0]?.message?.content?.trim();
  if (!reply) {
    throw new Error("AI Gateway returned an empty response.");
  }
  return reply;
}

async function callGeminiDirect(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    apiKey,
  )}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.75,
        maxOutputTokens: 600,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!reply) {
    throw new Error("Gemini returned an empty response.");
  }
  return reply;
}

async function generateCharacterAI(
  systemPrompt: string,
  userPrompt: string,
  roomSlug?: string,
): Promise<string> {
  // 1. Per-sanctuary encrypted Vault AI key (OpenAI or Gemini)
  if (roomSlug) {
    try {
      const { getRoomDatabase } = await import("@/lib/room-integrations.server");
      const { generateRoomReply } = await import("@/lib/room-ai.server");
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: room } = await asRoomPlatformClient(supabaseAdmin)
        .from("rooms")
        .select("id")
        .eq("slug", roomSlug)
        .maybeSingle();
      if (room?.id) {
        const roomDb = await getRoomDatabase(room.id, roomSlug);
        if (roomDb.integration?.ai?.apiKey) {
          return generateRoomReply(roomDb.integration.ai, systemPrompt, [
            { role: "user", content: userPrompt },
          ]);
        }
      }
    } catch {
      // Fall through to server-side Gemini key / platform AI gateway
    }
  }

  // 2. Server-side GEMINI_API_KEY fallback (never supplied by clients)
  const serverGeminiKey = process.env.GEMINI_API_KEY?.trim();
  if (serverGeminiKey) {
    return callGeminiDirect(serverGeminiKey, systemPrompt, userPrompt);
  }

  // 3. Platform AI Gateway fallback (LOVABLE_API_KEY)
  return callLovableCloudGateway(systemPrompt, userPrompt);
}

function sanitizeCharacterAvatarUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed.slice(0, 2000);
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
    // Cap inline data URLs at ~2MB to keep payload and storage healthy
    return trimmed.length <= 2_500_000 ? trimmed : null;
  }
  return null;
}

export const saveCharacterPersona = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: SavePersonaInput) => {
    if (!input?.character_id?.trim()) throw new Error("Character ID is required");
    if (!input?.character_name?.trim()) throw new Error("Character Name is required");
    if (!input?.raw_personality?.trim()) throw new Error("Personality description is required");
    if (!input?.event_context?.trim()) throw new Error("Event context is required");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { hasAdminRole, canManageSanctuary } = await import("@/lib/room-access.server");
    const isAdmin = await hasAdminRole(context.supabase, context.userId);
    let room: { id: string; slug: string; author_id: string | null } | null = null;
    if (data.roomSlug) {
      const { data: roomRow } = await asRoomPlatformClient(context.supabase)
        .from("rooms")
        .select("id, slug, author_id")
        .eq("slug", data.roomSlug)
        .maybeSingle();
      room = roomRow;
    }
    await requireCharacterAdministrator(
      context.userId,
      async (userId) => isAdmin || (await canManageSanctuary(context.supabase, room, userId)),
    );
    if (!isAdmin && (!data.roomSlug || !room)) {
      throw new Error("Forbidden: sanctuary owner or admin access required.");
    }

    const characterId = data.character_id.trim().toLowerCase();
    const {
      getCompiledCharacterAsync,
      isCharacterAssignedToSanctuary,
      saveCompiledCharacterAsync,
    } = await import("@/lib/character-store.server");
    if (!isAdmin) {
      const existing = await getCompiledCharacterAsync(characterId);
      if (existing && !isCharacterAssignedToSanctuary(existing, data.roomSlug, room?.id ?? null)) {
        throw new Error("This character belongs to another sanctuary.");
      }
    }

    const userPrompt = `Character Name: ${data.character_name}\nRaw Personality: ${data.raw_personality}\nCurrent Story Event Context: ${data.event_context}`;
    const compiledPrompt = await generateCharacterAI(
      PERSONA_COMPILER_SYSTEM_PROMPT,
      userPrompt,
      data.roomSlug,
    );

    const avatarUrl = sanitizeCharacterAvatarUrl(data.avatar_url);

    await saveCompiledCharacterAsync(
      {
        character_id: characterId,
        character_name: data.character_name.trim(),
        raw_personality: data.raw_personality.trim(),
        event_context: data.event_context.trim(),
        compiled_system_prompt: compiledPrompt,
        deployment_status: "deployed",
        updated_at: new Date().toISOString(),
        room_slug: data.roomSlug,
        room_id: room?.id ?? null,
        avatar_url: avatarUrl,
      },
      { allowCrossSanctuary: isAdmin },
    );

    return {
      success: true,
      character_id: characterId,
      character_name: data.character_name.trim(),
      compiled_system_prompt: compiledPrompt,
      deployment_status: "deployed",
      avatar_url: avatarUrl,
    } satisfies SavePersonaResult;
  });

/** Public-safe character listing: returns deployed personas without private notes or system prompts. */
export const getAvailableCharacters = createServerFn({ method: "GET" })
  .inputValidator((input?: { roomSlug?: string }) => input ?? {})
  .handler(async ({ data }) => {
    const { listPublicCharactersAsync } = await import("@/lib/character-store.server");
    return listPublicCharactersAsync(data.roomSlug);
  });

/** Privileged character listing for authenticated admins and sanctuary owners to edit personas. */
export const getManageableCharacters = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input?: { roomSlug?: string }) => input ?? {})
  .handler(async ({ data, context }) => {
    const { hasAdminRole, canManageSanctuary } = await import("@/lib/room-access.server");
    const isAdmin = await hasAdminRole(context.supabase, context.userId);
    if (!isAdmin) {
      if (!data.roomSlug) {
        throw new Error("Forbidden: admin access required.");
      }
      const { data: room } = await asRoomPlatformClient(context.supabase)
        .from("rooms")
        .select("slug, author_id")
        .eq("slug", data.roomSlug)
        .maybeSingle();
      if (!(await canManageSanctuary(context.supabase, room, context.userId))) {
        throw new Error("Forbidden: sanctuary owner or admin access required.");
      }
    }
    const { listCompiledCharactersAsync } = await import("@/lib/character-store.server");
    return listCompiledCharactersAsync(data.roomSlug);
  });

export const chatWithCharacter = createServerFn({ method: "POST" })
  .inputValidator((input: ChatCharacterInput) => characterChatInputSchema.parse(input))
  .handler(async ({ data }) => {
    const { fetchRoomBySlug, PRIMARY_ROOM_SLUG } = await import("@/lib/rooms");
    const roomSlug = data.roomSlug ?? PRIMARY_ROOM_SLUG;
    let publishedRoom = false;
    try {
      publishedRoom = isSanctuaryPublished(await fetchRoomBySlug(roomSlug));
    } catch {
      publishedRoom = false;
    }
    if (!publishedRoom) {
      return {
        success: false,
        reply: "This sanctuary is not available.",
        character_id: data.character_id,
        notFound: true,
      } satisfies ChatCharacterResult;
    }

    let request: Request | undefined;
    try {
      const serverMod = (await import("@tanstack/react-start/server")) as unknown as {
        getRequest?: () => Request;
      };
      request = serverMod.getRequest?.();
    } catch {
      // ignore
    }
    const rate = await enforceCharacterChatRateLimit(request);
    if (!rate.allowed) {
      return {
        success: false,
        reply: "",
        character_id: data.character_id,
        rateLimited: true,
        remaining: rate.remaining,
        error: rate.error,
      } satisfies ChatCharacterResult;
    }

    const { getCompiledCharacterAsync } = await import("@/lib/character-store.server");
    const character = await getCompiledCharacterAsync(data.character_id, roomSlug);
    if (!character || (character.deployment_status ?? "").toLowerCase() !== "deployed") {
      return {
        success: false,
        reply: `No deployed persona found for "${data.character_id}". An author must deploy this character first.`,
        character_id: data.character_id,
        notFound: true,
      } satisfies ChatCharacterResult;
    }

    const reply = await generateCharacterAI(
      buildCharacterChatSystemPrompt(character.compiled_system_prompt),
      data.user_query.trim(),
      roomSlug,
    );

    return {
      success: true,
      reply,
      character_id: character.character_id,
      remaining: rate.remaining,
    } satisfies ChatCharacterResult;
  });
