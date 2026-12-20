import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { isKeeperVisitorId } from "@/lib/keeper";
import {
  evaluateReadingProgress,
  type ReaderActivitySummary,
  type ReaderChapterActivity,
  type ReadingProgressEvaluation,
  type ReadingProgressState,
} from "@/lib/keeper-progress";

export interface KeeperProgressStoreRecord extends ReadingProgressState {
  readerKey: string;
  roomId: string;
  chapterId: string;
  chapterNumber: number;
}

export interface KeeperProgressStore {
  getCompletedChapterNumbers(readerKey: string, roomId: string): Promise<Set<number>>;
  getReaderActivity(readerKey: string, roomId: string): Promise<ReaderChapterActivity[]>;
  getProgress(
    readerKey: string,
    roomId: string,
    chapterId: string,
  ): Promise<ReadingProgressState | null>;
  saveProgress(record: KeeperProgressStoreRecord): Promise<void>;
  reset?(): void;
}

export type KeeperProgressIdentity = {
  readerKey: string | null;
  progressToken?: string;
};

function fromHex(value: string): ArrayBuffer {
  const buffer = new ArrayBuffer(value.length / 2);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(value.slice(i * 2, i * 2 + 2), 16);
  }
  return buffer;
}

async function getProgressSigningKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/** Issues a tamper-proof browser identifier for anonymous reading progress. */
export async function createKeeperProgressToken(secret: string): Promise<string> {
  const visitorId = crypto.randomUUID();
  const signature = await crypto.subtle.sign(
    "HMAC",
    await getProgressSigningKey(secret),
    new TextEncoder().encode(visitorId),
  );
  const hexSignature = Array.from(new Uint8Array(signature), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${visitorId}.${hexSignature}`;
}

/** Validates the server signature before a guest identifier can select progress rows. */
export async function verifyKeeperProgressToken(
  secret: string,
  token: string | null,
): Promise<string | null> {
  if (!token) return null;
  const [visitorId, signature, extra] = token.split(".");
  if (
    extra !== undefined ||
    !isKeeperVisitorId(visitorId ?? null) ||
    !signature ||
    !/^[0-9a-f]{64}$/i.test(signature)
  ) {
    return null;
  }
  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await getProgressSigningKey(secret),
      fromHex(signature),
      new TextEncoder().encode(visitorId),
    );
    return valid ? visitorId.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** Resolves a guest key only from a server-signed token, issuing a new one otherwise. */
export async function resolveGuestKeeperProgressIdentity(
  secret: string | null,
  suppliedToken: string | null,
): Promise<KeeperProgressIdentity> {
  if (!secret) return { readerKey: null };
  const existingId = await verifyKeeperProgressToken(secret, suppliedToken);
  if (existingId) return { readerKey: `visitor:${existingId}` };
  const progressToken = await createKeeperProgressToken(secret);
  const visitorId = progressToken.split(".")[0];
  return visitorId
    ? { readerKey: `visitor:${visitorId}`, progressToken }
    : { readerKey: null };
}

/** Confirms a progress update targets the published chapter the reader actually opened. */
export function isPublishedProgressChapter(
  chapter: { id: string; number: number; published_at: string | null } | null,
  requestedId: string,
  requestedNumber: number,
): boolean {
  return Boolean(
    chapter &&
      chapter.published_at &&
      chapter.id === requestedId &&
      chapter.number === requestedNumber,
  );
}

function recordKey(readerKey: string, roomId: string, chapterId: string): string {
  return `${readerKey}:${roomId}:${chapterId}`;
}

/**
 * Explicit in-memory adapter intended strictly for unit tests.
 * Production paths always persist to Supabase `keeper_reader_progress`.
 */
export function createMemoryKeeperProgressStore(): KeeperProgressStore {
  const store = new Map<string, KeeperProgressStoreRecord>();
  return {
    async getCompletedChapterNumbers(readerKey, roomId) {
      const completed = new Set<number>();
      for (const record of store.values()) {
        if (record.readerKey === readerKey && record.roomId === roomId && record.completedAt) {
          completed.add(record.chapterNumber);
        }
      }
      return completed;
    },
    async getReaderActivity(readerKey, roomId) {
      const items: ReaderChapterActivity[] = [];
      for (const record of store.values()) {
        if (record.readerKey === readerKey && record.roomId === roomId) {
          items.push({
            chapterNumber: record.chapterNumber,
            elapsedSeconds: record.elapsedSeconds,
            scrollIntervals: record.scrollIntervals,
            maxScrollPercent: record.maxScrollPercent,
            completed: Boolean(record.completedAt),
            completedAt: record.completedAt,
          });
        }
      }
      return items.sort((a, b) => a.chapterNumber - b.chapterNumber);
    },
    async getProgress(readerKey, roomId, chapterId) {
      const rec = store.get(recordKey(readerKey, roomId, chapterId));
      if (!rec) return null;
      return {
        elapsedSeconds: rec.elapsedSeconds,
        scrollIntervals: rec.scrollIntervals,
        maxScrollPercent: rec.maxScrollPercent,
        lastHeartbeatAtMs: rec.lastHeartbeatAtMs,
        completedAt: rec.completedAt,
      };
    },
    async saveProgress(record) {
      store.set(recordKey(record.readerKey, record.roomId, record.chapterId), { ...record });
    },
    reset() {
      store.clear();
    },
  };
}

let testStoreOverride: KeeperProgressStore | null = null;

/** Injects an explicit store adapter for isolated unit tests (pass `null` to restore Supabase). */
export function setKeeperProgressStoreForTests(store: KeeperProgressStore | null): void {
  testStoreOverride = store;
}

/** Resets the injected test store if active. */
export function resetMemoryKeeperProgress(): void {
  testStoreOverride?.reset?.();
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
          order: (
            col3: string,
            opts: { ascending: boolean },
          ) => Promise<{
            data: Array<{
              chapter_number: number;
              elapsed_seconds: number;
              scroll_intervals: number;
              max_scroll_percent: number;
              completed_at: string | null;
            }> | null;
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

const supabaseKeeperProgressStore: KeeperProgressStore = {
  async getCompletedChapterNumbers(readerKey, roomId) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return new Set();
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as unknown as ProgressTableClient)
      .from("keeper_reader_progress")
      .select("chapter_number")
      .eq("reader_key", readerKey)
      .eq("room_id", roomId)
      .not("completed_at", "is", null);

    if (error) {
      console.error("Keeper progress read failed:", error.message);
      return new Set();
    }
    return new Set((data ?? []).map((r) => r.chapter_number));
  },

  async getReaderActivity(readerKey, roomId) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return [];
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as unknown as ProgressTableClient)
      .from("keeper_reader_progress")
      .select("chapter_number, elapsed_seconds, scroll_intervals, max_scroll_percent, completed_at")
      .eq("reader_key", readerKey)
      .eq("room_id", roomId)
      .order("chapter_number", { ascending: true });

    if (error) {
      console.error("Keeper activity read failed:", error.message);
      return [];
    }
    return (data ?? []).map((row) => ({
      chapterNumber: row.chapter_number,
      elapsedSeconds: row.elapsed_seconds,
      scrollIntervals: row.scroll_intervals,
      maxScrollPercent: row.max_scroll_percent,
      completed: Boolean(row.completed_at),
      completedAt: row.completed_at,
    }));
  },

  async getProgress(readerKey, roomId, chapterId) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return null;
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as unknown as ProgressTableClient)
      .from("keeper_reader_progress")
      .select(
        "elapsed_seconds, scroll_intervals, max_scroll_percent, last_heartbeat_at, completed_at",
      )
      .eq("reader_key", readerKey)
      .eq("room_id", roomId)
      .eq("chapter_id", chapterId)
      .maybeSingle();

    if (error) {
      console.error("Keeper progress lookup failed:", error.message);
      throw new Error("Reading progress storage unavailable.");
    }
    if (!data) return null;
    return {
      elapsedSeconds: data.elapsed_seconds,
      scrollIntervals: data.scroll_intervals,
      maxScrollPercent: data.max_scroll_percent,
      lastHeartbeatAtMs: Date.parse(data.last_heartbeat_at) || 0,
      completedAt: data.completed_at,
    };
  },

  async saveProgress(record) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY is required to persist reading progress.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as unknown as ProgressTableClient)
      .from("keeper_reader_progress")
      .upsert(
        {
          reader_key: record.readerKey,
          room_id: record.roomId,
          chapter_id: record.chapterId,
          chapter_number: record.chapterNumber,
          elapsed_seconds: record.elapsedSeconds,
          scroll_intervals: record.scrollIntervals,
          max_scroll_percent: record.maxScrollPercent,
          completed_at: record.completedAt,
          last_heartbeat_at: new Date(record.lastHeartbeatAtMs).toISOString(),
        },
        { onConflict: "reader_key,room_id,chapter_id" },
      );

    if (error) {
      console.error("Keeper progress upsert failed:", error.message);
      throw new Error("Could not persist reading progress.");
    }
  },
};

function getActiveStore(): KeeperProgressStore {
  return testStoreOverride ?? supabaseKeeperProgressStore;
}

/** Resolves authenticated progress or a guest identity signed by this server. */
export async function resolveKeeperReaderIdentity(request: Request): Promise<KeeperProgressIdentity> {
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
          return { readerKey: `user:${data.user.id}` };
        }
      } catch {
        // Fall back to visitor/network key
      }
    }
  }

  return resolveGuestKeeperProgressIdentity(
    process.env["KEEPER_PROGRESS_SIGNING_SECRET"]?.trim() || null,
    request.headers.get("x-keeper-progress-token"),
  );
}

export async function getCompletedChapterNumbersForReader(
  readerKey: string | null,
  roomId: string,
): Promise<Set<number>> {
  if (!readerKey) return new Set();
  return getActiveStore().getCompletedChapterNumbers(readerKey, roomId);
}

/** Returns per-chapter and aggregate server-verified reading activity for one reader in a sanctuary. */
export async function getReaderActivitySummary(
  readerKey: string | null,
  roomId: string,
): Promise<ReaderActivitySummary> {
  if (!readerKey) {
    return {
      completedChapters: [],
      totalReadingSeconds: 0,
      totalScrollIntervals: 0,
      chapters: [],
    };
  }
  const chapters = await getActiveStore().getReaderActivity(readerKey, roomId);
  return {
    completedChapters: chapters.filter((c) => c.completed).map((c) => c.chapterNumber),
    totalReadingSeconds: chapters.reduce((sum, c) => sum + c.elapsedSeconds, 0),
    totalScrollIntervals: chapters.reduce((sum, c) => sum + c.scrollIntervals, 0),
    chapters,
  };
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
  const store = getActiveStore();
  const nowMs = params.nowMs ?? Date.now();

  const prev: ReadingProgressState = (await store.getProgress(
    params.readerKey,
    params.roomId,
    params.chapterId,
  )) ?? {
    elapsedSeconds: 0,
    scrollIntervals: 0,
    maxScrollPercent: 0,
    lastHeartbeatAtMs: 0,
    completedAt: null,
  };

  const evaluation = evaluateReadingProgress(prev, {
    scrollPercent: params.scrollPercent,
    elapsedDeltaSeconds: params.elapsedDeltaSeconds,
    nowMs,
  });

  await store.saveProgress({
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

  return evaluation;
}
