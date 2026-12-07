import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { saveCharacterPersonaCore } from "@/lib/character.functions";
import { requireCharacterAdministrator } from "@/lib/character-authorization";

const personaSchema = z.object({
  character_id: z.string().min(1),
  character_name: z.string().min(1),
  raw_personality: z.string().min(1),
  event_context: z.string().min(1),
  voice_id: z.string().max(128).optional(),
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

          const result = await saveCharacterPersonaCore(parsed.data);
          return new Response(JSON.stringify(result), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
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
