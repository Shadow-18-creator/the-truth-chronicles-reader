import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { isKeeperVisitorId } from "@/lib/keeper";
import {
  evaluateReadingProgress,
  type ReadingProgressEvaluation,
  type ReadingProgressState,
} from "@/lib/keeper-progress";

type ProgressRecord = ReadingProgressState & {
  readerKey: string;
  roomId: string;
  chapterId: string;
  chapterNumber: number;
};

const memoryProgressStore = new Map<string, ProgressRecord>();

function memoryKey(readerKey: string, roomId: string, chapterId: string): string {
  return `${readerKey}:${roomId}:${chapterId}`;
}

export function resetMemoryKeeperProgress(): void {
  memoryProgressStore.clear();
}

/**
 * Resolves a unique per-reader key:
 * - Authenticated user -> `user:<supabaseUserId>`
 * - Guest with valid `x-keeper-visitor` UUID -> `visitor:<uuid>`
 * - Fallback network key -> `network:<ipKey>`
 */
export async function resolveKeeperReaderKey(
  request: Request,
  fallbackIpKey: string | null,
): Promise<string | null> {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice("Bearer ".length).trim();
    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const key =
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

    if (token && url && key) {
      try {
        const authClient = createClient<Database>(url, key, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data } = await authClient.auth.getUser(token);
        if (data?.user?.id) {
          return `user:${data.user.id}`;
        }
      } catch {
        // Fall back to visitor/network key
      }
    }
  }

  const visitorHeader = request.headers.get("x-keeper-visitor");
  if (isKeeperVisitorId(visitorHeader)) {
    return `visitor:${visitorHeader.toLowerCase()}`;
  }

  return fallbackIpKey ? `network:${fallbackIpKey}` : null;
}

type ProgressTableClient = {
  from: (table: "keeper_reader_progress") => {
    select: (cols: string) => {
      eq: (
        col: string,
        val: string,
      ) => {
        eq: (
          col2: string,
          val2: string,
        ) => {
          eq: (
            col3: string,
            val3: string,
          ) => {
            maybeSingle: () => Promise<{
              data: {
                elapsed_seconds: number;
                scroll_intervals: number;
                max_scroll_percent: number;
                last_heartbeat_at: string;
                completed_at: string | null;
              } | null;
              error: { message: string } | null;
            }>;
          };
          not: (
            col3: string,
            op: string,
            val3: null,
          ) => Promise<{
            data: Array<{ chapter_number: number }> | null;
            error: { message: string } | null;
          }>;
        };
      };
    };
    upsert: (
      row: {
        reader_key: string;
        room_id: string;
        chapter_id: string;
        chapter_number: number;
        elapsed_seconds: number;
        scroll_intervals: number;
        max_scroll_percent: number;
        completed_at: string | null;
        last_heartbeat_at: string;
      },
      opts: { onConflict: string },
    ) => Promise<{ error: { message: string } | null }>;
  };
};

export async function getCompletedChapterNumbersForReader(
  readerKey: string | null,
  roomId: string,
): Promise<Set<number>> {
  if (!readerKey) return new Set();

  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data, error } = await (supabaseAdmin as unknown as ProgressTableClient)
        .from("keeper_reader_progress")
        .select("chapter_number")
        .eq("reader_key", readerKey)
        .eq("room_id", roomId)
        .not("completed_at", "is", null);

      if (!error && Array.isArray(data)) {
        return new Set(data.map((r) => r.chapter_number));
      }
    } catch {
      // Fall through to memory store
    }
  }

  const completed = new Set<number>();
  for (const record of memoryProgressStore.values()) {
    if (record.readerKey === readerKey && record.roomId === roomId && record.completedAt) {
      completed.add(record.chapterNumber);
    }
  }
  return completed;
}

export async function recordReaderProgressHeartbeat(params: {
  readerKey: string;
  roomId: string;
  chapterId: string;
  chapterNumber: number;
  scrollPercent: number;
  elapsedDeltaSeconds: number;
  nowMs?: number;
}): Promise<ReadingProgressEvaluation> {
  const nowMs = params.nowMs ?? Date.now();
  const mKey = memoryKey(params.readerKey, params.roomId, params.chapterId);

  let prev: ReadingProgressState = memoryProgressStore.get(mKey) ?? {
    elapsedSeconds: 0,
    scrollIntervals: 0,
    maxScrollPercent: 0,
    lastHeartbeatAtMs: 0,
    completedAt: null,
  };

  const hasSupabaseAdmin = Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );

  if (hasSupabaseAdmin) {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data, error } = await (supabaseAdmin as unknown as ProgressTableClient)
        .from("keeper_reader_progress")
        .select(
          "elapsed_seconds, scroll_intervals, max_scroll_percent, last_heartbeat_at, completed_at",
        )
        .eq("reader_key", params.readerKey)
        .eq("room_id", params.roomId)
        .eq("chapter_id", params.chapterId)
        .maybeSingle();

      if (!error && data) {
        prev = {
          elapsedSeconds: data.elapsed_seconds,
          scrollIntervals: data.scroll_intervals,
          maxScrollPercent: data.max_scroll_percent,
          lastHeartbeatAtMs: Date.parse(data.last_heartbeat_at) || 0,
          completedAt: data.completed_at,
        };
      }
    } catch {
      // Use memory state as fallback
    }
  }

  const evaluation = evaluateReadingProgress(prev, {
    scrollPercent: params.scrollPercent,
    elapsedDeltaSeconds: params.elapsedDeltaSeconds,
    nowMs,
  });

  memoryProgressStore.set(mKey, {
    readerKey: params.readerKey,
    roomId: params.roomId,
    chapterId: params.chapterId,
    chapterNumber: params.chapterNumber,
    elapsedSeconds: evaluation.elapsedSeconds,
    scrollIntervals: evaluation.scrollIntervals,
    maxScrollPercent: evaluation.maxScrollPercent,
    lastHeartbeatAtMs: nowMs,
    completedAt: evaluation.completedAt,
  });

  if (hasSupabaseAdmin) {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error: upsertErr } = await (supabaseAdmin as unknown as ProgressTableClient)
        .from("keeper_reader_progress")
        .upsert(
          {
            reader_key: params.readerKey,
            room_id: params.roomId,
            chapter_id: params.chapterId,
            chapter_number: params.chapterNumber,
            elapsed_seconds: evaluation.elapsedSeconds,
            scroll_intervals: evaluation.scrollIntervals,
            max_scroll_percent: evaluation.maxScrollPercent,
            completed_at: evaluation.completedAt,
            last_heartbeat_at: new Date(nowMs).toISOString(),
          },
          { onConflict: "reader_key,room_id,chapter_id" },
        );
      if (upsertErr) {
        console.warn("Keeper progress Supabase upsert failed:", upsertErr.message);
      }
    } catch (err) {
      console.warn("Keeper progress Supabase error:", err);
    }
  }

  return evaluation;
}
