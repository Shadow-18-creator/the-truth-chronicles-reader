import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { chatWithCharacterCore } from "@/lib/character.functions";

const chatSchema = z.object({
  character_id: z.string().min(1),
  user_query: z.string().min(1),
  gemini_api_key: z.string().optional(),
}).strict();

export const Route = createFileRoute("/api/character/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return new Response("Invalid JSON payload.", { status: 400 });
          }

          const parsed = chatSchema.safeParse(body);
          if (!parsed.success) {
            return new Response("Character ID and query are required.", { status: 400 });
          }

          const result = await chatWithCharacterCore(parsed.data, request);
          const status = result.rateLimited ? 429 : result.notFound ? 404 : 200;
          return new Response(JSON.stringify(result), {
            status,
            headers: { "Content-Type": "application/json" },
          });
        } catch (error) {
          console.error("API /api/character/chat error:", error);
          return new Response(
            JSON.stringify({ error: error instanceof Error ? error.message : "Internal error." }),
            { status: 500, headers: { "Content-Type": "application/json" } }
          );
        }
      },
    },
  },
});
