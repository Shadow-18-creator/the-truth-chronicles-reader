import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { checkRateLimit } from "@/lib/rate-limit.server";
import {
  DEFAULT_CHARACTER_VOICE_ID,
  getCompiledCharacterAsync,
} from "@/lib/character-store.server";
import { canUseSharedKeeperVoice, getKeeperIpRateLimitKey } from "@/lib/keeper";

const CHARACTER_VOICE_DAILY_LIMIT = 10;
const CHARACTER_VOICE_BURST_LIMIT = 5;
const CHARACTER_VOICE_IP_BURST_LIMIT = 10;
const CHARACTER_VOICE_IP_DAILY_LIMIT = 50;

const characterTtsSchema = z
  .object({
    character_id: z.string().trim().min(1).max(128),
    text: z.string().trim().min(1).max(2500),
    elevenLabsKey: z.string().max(512).optional(),
  })
  .strict();

async function getAuthContext(request: Request): Promise<{
  userId: string | null;
  isAdmin: boolean;
}> {
  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim()
    : "";
  const supabaseUrl = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];
  const publishableKey =
    process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];

  if (!token || !supabaseUrl || !publishableKey) {
    return { userId: null, isAdmin: false };
  }

  try {
    const authClient = createClient<Database>(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await authClient.auth.getUser(token);
    const userId = error ? null : data.user?.id ?? null;
    if (!userId) return { userId: null, isAdmin: false };

    const { data: isAdmin } = await authClient.rpc("has_role", {
      _user_id: userId,
      _role: "admin",
    });
    return { userId, isAdmin: isAdmin === true };
  } catch {
    return { userId: null, isAdmin: false };
  }
}

export const Route = createFileRoute("/api/character/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return new Response("Invalid character voice request.", { status: 400 });
          }

          const parsed = characterTtsSchema.safeParse(body);
          if (!parsed.success) {
            return new Response("Character ID and valid text (max 2500 chars) are required.", {
              status: 400,
            });
          }

          const { character_id, text, elevenLabsKey } = parsed.data;
          const personalKey = elevenLabsKey?.trim() || null;

          const { userId, isAdmin } = await getAuthContext(request);

          if (!isAdmin) {
            const rawIp =
              request.headers.get("cf-connecting-ip") ||
              request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
              null;
            const ipKey = await getKeeperIpRateLimitKey(rawIp);

            if (ipKey) {
              const charIpKey = ipKey.replace(/^keeper_ip_/, "character_ip_");
              const ipBurst = await checkRateLimit(
                charIpKey,
                "character_voice_ip_burst",
                CHARACTER_VOICE_IP_BURST_LIMIT,
                1
              );
              if (!ipBurst.allowed) {
                return new Response(
                  "Too many character voices requested from this network. Please pause a moment.",
                  { status: 429 }
                );
              }
              const ipDaily = await checkRateLimit(
                charIpKey,
                "character_voice_ip_daily",
                CHARACTER_VOICE_IP_DAILY_LIMIT,
                1440
              );
              if (!ipDaily.allowed) {
                return new Response(
                  "Character voice synthesis has reached today's network limit. Please try again tomorrow.",
                  { status: 429 }
                );
              }
            }
          }

          if (!canUseSharedKeeperVoice(Boolean(userId), Boolean(personalKey))) {
            return new Response(
              "Sign in to hear the character's voice, or add your own ElevenLabs key.",
              { status: 401 }
            );
          }

          if (userId && !isAdmin) {
            const userBurst = await checkRateLimit(
              userId,
              "character_voice_user_burst",
              CHARACTER_VOICE_BURST_LIMIT,
              1
            );
            if (!userBurst.allowed) {
              return new Response(
                "The character's voice needs a breath — try again in a minute.",
                { status: 429 }
              );
            }
            const userDaily = await checkRateLimit(
              userId,
              "character_voice_user_daily",
              CHARACTER_VOICE_DAILY_LIMIT,
              1440
            );
            if (!userDaily.allowed) {
              return new Response(
                `You've used all ${CHARACTER_VOICE_DAILY_LIMIT} spoken character replies for today. Voice energy replenishes tomorrow.`,
                { status: 429 }
              );
            }
          }

          // Voice is strictly decided by the Admin and stored per character on the server
          const character = await getCompiledCharacterAsync(character_id);
          if (!character) {
            return new Response(`Character "${character_id}" was not found.`, { status: 404 });
          }

          const rawVoiceId = character.voice_id?.trim() || DEFAULT_CHARACTER_VOICE_ID;
          const voiceId = /^[A-Za-z0-9_-]{1,128}$/.test(rawVoiceId)
            ? rawVoiceId
            : DEFAULT_CHARACTER_VOICE_ID;

          const key = personalKey ?? process.env["ELEVENLABS_API_KEY"];
          if (!key) {
            return new Response("ElevenLabs voice service is not configured yet.", { status: 503 });
          }

          const upstream = await fetch(
            `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
            {
              method: "POST",
              headers: { "xi-api-key": key, "Content-Type": "application/json" },
              body: JSON.stringify({
                text: text.trim(),
                model_id: "eleven_turbo_v2_5",
                voice_settings: {
                  stability: 0.5,
                  similarity_boost: 0.75,
                  style: 0.4,
                  use_speaker_boost: true,
                },
              }),
            }
          );

          if (!upstream.ok) {
            const detail = (await upstream.text()).replaceAll(key, "[redacted]");
            console.error("Character ElevenLabs error", upstream.status, detail);
            if (upstream.status === 401) {
              return new Response(
                personalKey
                  ? "Your ElevenLabs key was rejected — check it and try again."
                  : "The site's ElevenLabs key was rejected.",
                { status: 402 }
              );
            }
            if (upstream.status === 429) {
              return new Response("ElevenLabs rate limit reached — please try again shortly.", {
                status: 429,
              });
            }
            return new Response("Character voice synthesis failed.", { status: 502 });
          }

          const audioBuffer = await upstream.arrayBuffer();
          return new Response(audioBuffer, {
            status: 200,
            headers: {
              "Content-Type": "audio/mpeg",
              "Cache-Control": "no-store",
            },
          });
        } catch (err) {
          console.error("Character TTS error:", err);
          return new Response("Character voice synthesis error.", { status: 500 });
        }
      },
    },
  },
});
