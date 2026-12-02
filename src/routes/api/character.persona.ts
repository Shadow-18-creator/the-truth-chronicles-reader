import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { saveCompiledCharacter } from "@/lib/character-store.server";
import { postToN8n } from "@/lib/character.functions";
import { requireCharacterAdministrator } from "@/lib/character-authorization";

const personaSchema = z.object({
  character_id: z.string().min(1),
  character_name: z.string().min(1),
  raw_personality: z.string().min(1),
  event_context: z.string().min(1),
  gemini_api_key: z.string().optional(),
}).strict();

export const Route = createFileRoute("/api/character/persona")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const authHeader = request.headers.get("authorization");
          if (!authHeader?.startsWith("Bearer ")) {
            return new Response("Author access only.", { status: 401 });
          }

          const token = authHeader.slice("Bearer ".length).trim();
          const url = process.env["SUPABASE_URL"];
          const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
          if (!url || !publishableKey || !token) {
            return new Response("Authentication service unavailable.", { status: 503 });
          }

          const authClient = createClient<Database>(url, publishableKey, {
            global: { headers: { Authorization: `Bearer ${token}` } },
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const { data: userData, error: userError } = await authClient.auth.getUser(token);
          const userId = userData.user?.id;
          if (userError || !userId) {
            return new Response("Your session has expired. Please sign in again.", { status: 401 });
          }

          try {
            await requireCharacterAdministrator(userId, async (verifiedUserId) => {
              const { data: isAdmin, error } = await authClient.rpc("has_role", {
                _user_id: verifiedUserId,
                _role: "admin",
              });
              return !error && isAdmin === true;
            });
          } catch {
            return new Response("Only the author can change character personas.", { status: 403 });
          }

          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return new Response("Invalid JSON payload.", { status: 400 });
          }

          const parsed = personaSchema.safeParse(body);
          if (!parsed.success) {
            return new Response("Invalid persona data. All fields required.", { status: 400 });
          }

          const { character_id, character_name, raw_personality, event_context, gemini_api_key } = parsed.data;
          const webhookUrl = process.env.N8N_SAVE_PERSONA_URL;
          const apiKey = gemini_api_key?.trim() || process.env.GEMINI_API_KEY || "";

          if (!apiKey) {
            return new Response(
              JSON.stringify({ error: "Gemini API key is required. Please set GEMINI_API_KEY in .env or pass gemini_api_key." }),
              { status: 400, headers: { "Content-Type": "application/json" } }
            );
          }

          if (!webhookUrl) {
            return new Response(
              JSON.stringify({ error: "N8N_SAVE_PERSONA_URL is not configured in .env." }),
              { status: 503, headers: { "Content-Type": "application/json" } }
            );
          }

          const payload = {
            gemini_api_key: apiKey,
            character_id: character_id.trim().toLowerCase(),
            character_name: character_name.trim(),
            raw_personality: raw_personality.trim(),
            event_context: event_context.trim(),
          };

          const { response: upstream, text: rawText } = await postToN8n(webhookUrl, payload);

          if (!upstream.ok) {
            return new Response(rawText || "n8n compiler failed.", { status: upstream.status });
          }

          let resData: any;
          try {
            resData = JSON.parse(rawText);
          } catch {
            resData = { compiled_system_prompt: rawText };
          }

          const item = Array.isArray(resData) ? resData[0] : resData;
          const compiledPrompt =
            item?.compiled_system_prompt || item?.prompt || item?.system_prompt || item?.output || rawText;
          const status = item?.status || item?.deployment_status || "deployed";

          saveCompiledCharacter({
            character_id: payload.character_id,
            character_name: payload.character_name,
            raw_personality: payload.raw_personality,
            event_context: payload.event_context,
            compiled_system_prompt: compiledPrompt,
            deployment_status: status,
            updated_at: new Date().toISOString(),
          });

          return new Response(
            JSON.stringify({
              success: true,
              character_id: payload.character_id,
              character_name: payload.character_name,
              compiled_system_prompt: compiledPrompt,
              deployment_status: status,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        } catch (error) {
          console.error("API /api/character/persona error:", error);
          return new Response(
            JSON.stringify({ error: error instanceof Error ? error.message : "Internal error." }),
            { status: 500, headers: { "Content-Type": "application/json" } }
          );
        }
      },
    },
  },
});
