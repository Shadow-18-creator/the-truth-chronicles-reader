import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getClientIpFromRequest, getKeeperIpRateLimitKey } from "@/lib/keeper";
import {
  getReaderActivitySummary,
  recordReaderProgressHeartbeat,
  resolveKeeperReaderKey,
} from "@/lib/keeper-progress.server";
import { asRoomPlatformClient } from "@/lib/room-database.types";
import { PRIMARY_ROOM_SLUG } from "@/lib/rooms";

const progressPostSchema = z
  .object({
    roomSlug: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    chapterId: z.string().uuid(),
    chapterNumber: z.number().int().min(1).max(10000),
    scrollPercent: z.number().min(0).max(100),
    elapsedDeltaSeconds: z.number().min(0).max(60),
  })
  .strict();

export const Route = createFileRoute("/api/keeper/progress")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const roomSlug = url.searchParams.get("roomSlug")?.trim() || PRIMARY_ROOM_SLUG;
          const ipKey = await getKeeperIpRateLimitKey(getClientIpFromRequest(request));
          const readerKey = await resolveKeeperReaderKey(request, ipKey);
          if (!readerKey) {
            return Response.json({
              completedChapters: [],
              totalReadingSeconds: 0,
              totalScrollIntervals: 0,
              chapters: [],
            });
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: room } = await asRoomPlatformClient(supabaseAdmin)
            .from("rooms")
            .select("id")
            .eq("slug", roomSlug)
            .maybeSingle();
          if (!room?.id) {
            return Response.json({
              completedChapters: [],
              totalReadingSeconds: 0,
              totalScrollIntervals: 0,
              chapters: [],
            });
          }

          const summary = await getReaderActivitySummary(readerKey, room.id);
          return Response.json(summary);
        } catch (err) {
          console.error("Keeper progress GET error", err);
          return new Response("Could not load reading progress.", { status: 500 });
        }
      },
      POST: async ({ request }) => {
        try {
          const raw: unknown = await request.json();
          const parsed = progressPostSchema.safeParse(raw);
          if (!parsed.success) {
            return new Response("Invalid reading progress payload.", { status: 400 });
          }

          const {
            roomSlug = PRIMARY_ROOM_SLUG,
            chapterId,
            chapterNumber,
            scrollPercent,
            elapsedDeltaSeconds,
          } = parsed.data;

          const ipKey = await getKeeperIpRateLimitKey(getClientIpFromRequest(request));
          const readerKey = await resolveKeeperReaderKey(request, ipKey);
          if (!readerKey) {
            return new Response("Reader identity could not be determined.", { status: 400 });
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: room, error: roomErr } = await asRoomPlatformClient(supabaseAdmin)
            .from("rooms")
            .select("id, status")
            .eq("slug", roomSlug)
            .maybeSingle();
          if (roomErr || !room || room.status !== "published") {
            return new Response("Sanctuary not found.", { status: 404 });
          }

          const result = await recordReaderProgressHeartbeat({
            readerKey,
            roomId: room.id,
            chapterId,
            chapterNumber,
            scrollPercent,
            elapsedDeltaSeconds,
          });

          return Response.json(result);
        } catch (err) {
          console.error("Keeper progress POST error", err);
          return new Response("Could not record reading progress.", { status: 500 });
        }
      },
    },
  },
});
