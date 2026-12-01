import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { checkRateLimit } from "@/lib/rate-limit.server";
import {
  canUseSharedKeeperVoice,
  getKeeperIpRateLimitKey,
  isKeeperVisitorId,
  KEEPER_DAILY_LIMIT,
  KEEPER_IP_BURST_LIMIT,
  KEEPER_IP_DAILY_LIMIT,
} from "@/lib/keeper";
import { VOICES } from "@/lib/watcher-voices";

const keeperVoiceIds = new Set(VOICES.map((voice) => voice.id));
const voiceRequestSchema = z.object({
  text: z.string().trim().min(1).max(2500),
  voiceId: z.string().refine((voiceId) => keeperVoiceIds.has(voiceId)),
  elevenLabsKey: z.string().max(512).optional(),
}).strict();

async function getAuthenticatedUserId(request: Request) {
  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length).trim() : "";
  const supabaseUrl = process.env["SUPABASE_URL"];
  const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!token || !supabaseUrl || !publishableKey) return null;

  const authClient = createClient<Database>(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await authClient.auth.getUser(token);
  return error ? null : data.user?.id ?? null;
}

export const Route = createFileRoute("/api/keeper/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return new Response("A valid text and voice are required.", { status: 400 });
          }
          const parsed = voiceRequestSchema.safeParse(body);
          if (!parsed.success) return new Response("A valid text and voice are required.", { status: 400 });
          const { text, voiceId, elevenLabsKey } = parsed.data;
          const personalKey = elevenLabsKey?.trim() || null;

          const ipKey = await getKeeperIpRateLimitKey(request.headers.get("cf-connecting-ip"));
          if (ipKey) {
            const ipBurst = await checkRateLimit(ipKey, "keeper_voice_ip_burst", KEEPER_IP_BURST_LIMIT, 1);
            if (!ipBurst.allowed) return new Response("Too many spoken replies from this network. Please try again shortly.", { status: 429 });
            const ipDaily = await checkRateLimit(ipKey, "keeper_voice_ip_daily", KEEPER_IP_DAILY_LIMIT, 1440);
            if (!ipDaily.allowed) return new Response("The Keeper's voice is resting for this network today. Please try again tomorrow.", { status: 429 });
          }

          const visitorHeader = request.headers.get("x-keeper-visitor");
          const visitorKey = isKeeperVisitorId(visitorHeader)
            ? `keeper_visitor_${visitorHeader.toLowerCase()}`
            : ipKey ?? "keeper_unidentified";
          const daily = await checkRateLimit(visitorKey, "keeper_voice_daily", KEEPER_DAILY_LIMIT, 1440);
          if (!daily.allowed) return new Response("You've used all 50 spoken replies for today. The Keeper returns tomorrow.", { status: 429 });
          const burst = await checkRateLimit(visitorKey, "keeper_voice_burst", 10, 1);
          if (!burst.allowed) return new Response("The Keeper's voice needs a breath — try again in a minute.", { status: 429 });

          const userId = personalKey ? null : await getAuthenticatedUserId(request);
          if (!canUseSharedKeeperVoice(Boolean(userId), Boolean(personalKey))) {
            return new Response("Sign in to use the site's voice, or add your own ElevenLabs key.", { status: 401 });
          }
          if (userId) {
            const userDaily = await checkRateLimit(userId, "keeper_voice_user_daily", KEEPER_DAILY_LIMIT, 1440);
            if (!userDaily.allowed) {
              return new Response("You've used all 50 spoken replies for today. The Keeper returns tomorrow.", { status: 429 });
            }
          }

          const key = personalKey ?? process.env["ELEVENLABS_API_KEY"];
          if (!key) return new Response("ElevenLabs is not connected.", { status: 503 });

          const response = await fetch(
            `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
            {
              method: "POST",
              headers: { "xi-api-key": key, "Content-Type": "application/json" },
              body: JSON.stringify({
                text: text.trim(),
                model_id: "eleven_turbo_v2_5",
                voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.4, use_speaker_boost: true },
              }),
            },
          );

          if (!response.ok) {
            const detail = (await response.text()).replaceAll(key, "[redacted]");
            console.error("Keeper ElevenLabs error", response.status, detail);
            if (response.status === 401) return new Response("Your ElevenLabs key was rejected — check it and try again.", { status: 402 });
            if (response.status === 429) return new Response("ElevenLabs rate limit hit — slow down or switch keys.", { status: 429 });
            return new Response("The Keeper's voice is temporarily unavailable.", { status: response.status });
          }

          return new Response(await response.arrayBuffer(), {
            status: 200,
            headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
          });
        } catch (error) {
          console.error("Keeper voice error", error);
          return new Response("The Keeper's voice is temporarily unavailable.", { status: 500 });
        }
      },
    },
  },
});