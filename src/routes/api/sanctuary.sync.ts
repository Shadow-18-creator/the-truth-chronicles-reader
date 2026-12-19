import { createFileRoute } from "@tanstack/react-router";
import { asRoomPlatformClient } from "@/lib/room-database.types";
import { getRoomIntegration } from "@/lib/room-integrations.server";
import { syncSanctuaryToPlatform, verifySyncWebhookSignature } from "@/lib/room-sync.server";

export const Route = createFileRoute("/api/sanctuary/sync")({
  server: {
    handlers: {
      /**
       * HMAC-SHA256 verified webhook receiver for syncing published chapters and
       * deployed character personas from an Author's Supabase to the Main DB.
       */
      POST: async ({ request }) => {
        try {
          const roomSlug = request.headers.get("x-sanctuary-slug")?.trim();
          const signature = request.headers.get("x-sanctuary-signature");
          if (!roomSlug || !signature) {
            return new Response("Missing x-sanctuary-slug or x-sanctuary-signature header.", {
              status: 400,
            });
          }

          const rawBody = await request.text();
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const db = asRoomPlatformClient(supabaseAdmin);

          const { data: room, error: roomErr } = await db
            .from("rooms")
            .select("id, slug, status")
            .eq("slug", roomSlug)
            .maybeSingle();

          if (roomErr || !room) {
            return new Response("Sanctuary not found.", { status: 404 });
          }

          const integration = await getRoomIntegration(room.id);
          if (!integration?.syncWebhookSecret) {
            return new Response("Sync webhook is not configured for this sanctuary.", {
              status: 403,
            });
          }

          const valid = await verifySyncWebhookSignature(
            rawBody,
            signature,
            integration.syncWebhookSecret,
          );
          if (!valid) {
            return new Response("Invalid webhook signature.", { status: 401 });
          }

          const result = await syncSanctuaryToPlatform(room.id, room.slug);
          return Response.json({ ok: true, roomSlug: room.slug, ...result });
        } catch (err) {
          console.error("Sanctuary sync webhook failed:", err);
          return new Response("Sanctuary sync failed.", { status: 500 });
        }
      },
    },
  },
});
