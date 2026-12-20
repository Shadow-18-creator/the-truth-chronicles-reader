import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  ensureKeeperProgressToken,
  MIN_INTERVAL_GAP_MS,
  MIN_READING_DURATION_SECONDS,
  MIN_SCROLL_INTERVALS,
  MIN_SCROLL_PERCENT,
  rememberKeeperProgressToken,
} from "@/lib/keeper-progress";
import { PRIMARY_ROOM_SLUG } from "@/lib/rooms";
import { toast } from "sonner";

const HEARTBEAT_INTERVAL_MS = 10_000;
const LOCAL_PROGRESS_PREFIX = "ttc_reading_progress_v1:";

type LocalReadingSnapshot = {
  elapsedSeconds: number;
  scrollIntervals: number;
  maxScrollPercent: number;
  completed: boolean;
  updatedAt: number;
};

function computeScrollPercent(): number {
  if (typeof window === "undefined" || typeof document === "undefined") return 0;
  const docEl = document.documentElement;
  const scrollTop = window.scrollY || docEl.scrollTop || 0;
  const viewportHeight = window.innerHeight || docEl.clientHeight || 0;
  const scrollHeight = docEl.scrollHeight || 0;
  if (scrollHeight <= viewportHeight) return 100;
  return Math.min(100, Math.round(((scrollTop + viewportHeight) / scrollHeight) * 100));
}

function readLocalSnapshot(storageKey: string): LocalReadingSnapshot | null {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalReadingSnapshot>;
    if (typeof parsed.elapsedSeconds !== "number") return null;
    return {
      elapsedSeconds: Math.max(0, parsed.elapsedSeconds),
      scrollIntervals: Math.max(0, parsed.scrollIntervals ?? 0),
      maxScrollPercent: Math.max(0, Math.min(100, parsed.maxScrollPercent ?? 0)),
      completed: Boolean(parsed.completed),
      updatedAt: parsed.updatedAt ?? Date.now(),
    };
  } catch {
    return null;
  }
}

function writeLocalSnapshot(storageKey: string, snapshot: LocalReadingSnapshot): void {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function useReadingProgress(params: {
  roomSlug?: string;
  chapterId?: string;
  chapterNumber?: number;
}) {
  const { roomSlug = PRIMARY_ROOM_SLUG, chapterId, chapterNumber } = params;
  const [keeperUnlocked, setKeeperUnlocked] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [scrollIntervals, setScrollIntervals] = useState(0);
  const [maxScrollPercent, setMaxScrollPercent] = useState(0);

  const maxScrollRef = useRef(0);
  const localSecondsRef = useRef(0);
  const localIntervalsRef = useRef(0);
  const lastIntervalAtRef = useRef(0);
  const announcedRef = useRef(false);
  const unlockedRef = useRef(false);

  useEffect(() => {
    if (!chapterId || !chapterNumber) return;

    const storageKey = `${LOCAL_PROGRESS_PREFIX}${roomSlug}:${chapterId}`;
    const saved = readLocalSnapshot(storageKey);
    const initialScroll = Math.max(saved?.maxScrollPercent ?? 0, computeScrollPercent());

    maxScrollRef.current = initialScroll;
    localSecondsRef.current = saved?.elapsedSeconds ?? 0;
    localIntervalsRef.current = saved?.scrollIntervals ?? 0;
    lastIntervalAtRef.current = 0;
    announcedRef.current = saved?.completed ?? false;
    unlockedRef.current = saved?.completed ?? false;

    setMaxScrollPercent(initialScroll);
    setElapsedSeconds(localSecondsRef.current);
    setScrollIntervals(localIntervalsRef.current);
    setKeeperUnlocked(unlockedRef.current);

    const recordScrollCheckpoint = () => {
      const pct = computeScrollPercent();
      const progressed = pct > maxScrollRef.current || pct >= MIN_SCROLL_PERCENT;
      if (pct > maxScrollRef.current) {
        maxScrollRef.current = pct;
        setMaxScrollPercent(pct);
      }
      const now = Date.now();
      if (
        progressed &&
        (lastIntervalAtRef.current === 0 || now - lastIntervalAtRef.current >= MIN_INTERVAL_GAP_MS)
      ) {
        lastIntervalAtRef.current = now;
        localIntervalsRef.current += 1;
        setScrollIntervals(localIntervalsRef.current);
      }
    };

    window.addEventListener("scroll", recordScrollCheckpoint, { passive: true });

    let cancelled = false;

    const syncHeartbeat = async (elapsedDeltaSeconds: number, keepalive = false) => {
      if (cancelled && !keepalive) return;
      if (!keepalive && document.visibilityState === "hidden") return;
      recordScrollCheckpoint();
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const progressToken = await ensureKeeperProgressToken(roomSlug, session?.access_token);
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (progressToken) headers["x-keeper-progress-token"] = progressToken;
        if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;

        const res = await fetch("/api/keeper/progress", {
          method: "POST",
          headers,
          keepalive,
          body: JSON.stringify({
            roomSlug,
            chapterId,
            chapterNumber,
            scrollPercent: maxScrollRef.current,
            elapsedDeltaSeconds,
          }),
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          progressToken?: unknown;
          elapsedSeconds?: number;
          scrollIntervals?: number;
          maxScrollPercent?: number;
          completed?: boolean;
          newlyCompleted?: boolean;
        };
        rememberKeeperProgressToken(data.progressToken);

        // Sync client display with server-anchored authoritative values
        if (typeof data.elapsedSeconds === "number") {
          localSecondsRef.current = Math.max(localSecondsRef.current, data.elapsedSeconds);
          setElapsedSeconds(data.elapsedSeconds);
        }
        if (typeof data.scrollIntervals === "number") {
          localIntervalsRef.current = Math.max(localIntervalsRef.current, data.scrollIntervals);
          setScrollIntervals(data.scrollIntervals);
        }
        if (typeof data.maxScrollPercent === "number") {
          maxScrollRef.current = Math.max(maxScrollRef.current, data.maxScrollPercent);
          setMaxScrollPercent(data.maxScrollPercent);
        }

        const isCompleted = Boolean(data.completed);
        unlockedRef.current = isCompleted;
        setKeeperUnlocked(isCompleted);

        writeLocalSnapshot(storageKey, {
          elapsedSeconds: data.elapsedSeconds ?? localSecondsRef.current,
          scrollIntervals: data.scrollIntervals ?? localIntervalsRef.current,
          maxScrollPercent: data.maxScrollPercent ?? maxScrollRef.current,
          completed: isCompleted,
          updatedAt: Date.now(),
        });

        if (data.newlyCompleted && !announcedRef.current) {
          announcedRef.current = true;
          toast.success(`Chapter ${chapterNumber} added to The Keeper's memory for your journey.`);
        }
      } catch {
        // Non-blocking background progress sync
      }
    };

    const onPageHide = () => {
      writeLocalSnapshot(storageKey, {
        elapsedSeconds: localSecondsRef.current,
        scrollIntervals: localIntervalsRef.current,
        maxScrollPercent: maxScrollRef.current,
        completed: unlockedRef.current,
        updatedAt: Date.now(),
      });
      void syncHeartbeat(10, true);
    };

    window.addEventListener("pagehide", onPageHide);

    // Local 1-second active reading clock while tab is visible
    const localClock = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        localSecondsRef.current += 1;
        setElapsedSeconds(localSecondsRef.current);
      }
    }, 1_000);

    // Initial server checkpoint at 0s, then periodic server-anchored sync every 10s
    void syncHeartbeat(0);
    const serverTimer = window.setInterval(() => {
      void syncHeartbeat(HEARTBEAT_INTERVAL_MS / 1000);
    }, HEARTBEAT_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.removeEventListener("scroll", recordScrollCheckpoint);
      window.removeEventListener("pagehide", onPageHide);
      window.clearInterval(localClock);
      window.clearInterval(serverTimer);
    };
  }, [roomSlug, chapterId, chapterNumber]);

  return {
    keeperUnlocked,
    elapsedSeconds,
    scrollIntervals,
    maxScrollPercent,
    requirements: {
      minSeconds: MIN_READING_DURATION_SECONDS,
      minIntervals: MIN_SCROLL_INTERVALS,
      minScrollPercent: MIN_SCROLL_PERCENT,
    },
  };
}
