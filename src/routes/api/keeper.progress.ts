import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  getReaderActivitySummary,
  isPublishedProgressChapter,
  recordReaderProgressHeartbeat,
  resolveKeeperReaderIdentity,
} from "@/lib/keeper-progress.server";
import { asRoomPlatformClient } from "@/lib/room-database.types";
import { PRIMARY_ROOM_SLUG } from "@/lib/rooms";

function progressResponse<T extends object>(
  payload: T,
  identity: Awaited<ReturnType<typeof resolveKeeperReaderIdentity>>,
): Response {
  return Response.json(
    {
      ...payload,
      ...(identity.progressToken ? { progressToken: identity.progressToken } : {}),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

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
          const identity = await resolveKeeperReaderIdentity(request);
          if (!identity.readerKey) {
            return progressResponse(
              {
                completedChapters: [],
                totalReadingSeconds: 0,
                totalScrollIntervals: 0,
                chapters: [],
              },
              identity,
            );
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: room } = await asRoomPlatformClient(supabaseAdmin)
            .from("rooms")
            .select("id")
            .eq("slug", roomSlug)
            .maybeSingle();
          if (!room?.id) {
            return progressResponse(
              {
                completedChapters: [],
                totalReadingSeconds: 0,
                totalScrollIntervals: 0,
                chapters: [],
              },
              identity,
            );
          }

          const summary = await getReaderActivitySummary(identity.readerKey, room.id);
          return progressResponse(summary, identity);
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

          const identity = await resolveKeeperReaderIdentity(request);
          if (!identity.readerKey) {
            return new Response("Secure reading progress is temporarily unavailable.", {
              status: 503,
            });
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

          const { getRoomDatabase } = await import("@/lib/room-integrations.server");
          const roomDatabase = await getRoomDatabase(room.id, roomSlug);
          const chapterQuery = asRoomPlatformClient(roomDatabase.client)
            .from("chapters")
            .select("id, number, published_at")
            .eq("id", chapterId)
            .not("published_at", "is", null);
          const { data: chapter, error: chapterError } = roomDatabase.usesPlatformDatabase
            ? await chapterQuery.eq("room_id", room.id).maybeSingle()
            : await chapterQuery.maybeSingle();
          if (chapterError) {
            console.error("Keeper progress chapter check failed:", chapterError.message);
            return new Response("Could not verify the published chapter.", { status: 503 });
          }
          if (!isPublishedProgressChapter(chapter, chapterId, chapterNumber)) {
            return new Response("Chapter not found.", { status: 404 });
          }

          const result = await recordReaderProgressHeartbeat({
            readerKey: identity.readerKey,
            roomId: room.id,
            chapterId,
            chapterNumber,
            scrollPercent,
            elapsedDeltaSeconds,
          });

          return progressResponse(result, identity);
        } catch (err) {
          console.error("Keeper progress POST error", err);
          return new Response("Could not record reading progress.", { status: 500 });
        }
      },
    },
  },
});
