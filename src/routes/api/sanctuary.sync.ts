import { createFileRoute } from "@tanstack/react-router";
import { asRoomPlatformClient } from "@/lib/room-database.types";
import { getRoomIntegration } from "@/lib/room-integrations.server";
import { invalidateRoomMemoryCache } from "@/lib/room-memory-cache.server";
import { verifySyncWebhookSignature } from "@/lib/room-sync.server";

export const Route = createFileRoute("/api/sanctuary/sync")({
  server: {
    handlers: {
      /**
       * HMAC-SHA256 verified webhook receiver for BYOK Author DBs.
       * Invalidates ephemeral server memory cache so readers immediately stream
       * fresh content from the Author's Supabase with zero permanent Main DB storage.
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

          invalidateRoomMemoryCache(room.slug);
          invalidateRoomMemoryCache(room.id);

          try {
            await db.from("sanctuary_provisioning_runs").insert({
              room_id: room.id,
              status: "succeeded",
              steps_json: [
                {
                  key: "sync_activate",
                  label: "Webhook cache invalidation",
                  status: "done",
                  detail: `Refreshed ephemeral stream cache for ${room.slug}.`,
                },
              ],
            });
          } catch {
            // Audit table migration may not be applied yet
          }

          return Response.json({ ok: true, roomSlug: room.slug, cacheInvalidated: true });
        } catch (err) {
          console.error("Sanctuary cache invalidation webhook failed:", err);
          return new Response("Sanctuary sync failed.", { status: 500 });
        }
      },
    },
  },
});
