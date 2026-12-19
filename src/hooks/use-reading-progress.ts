import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  getOrCreateKeeperVisitorId,
  MIN_READING_DURATION_SECONDS,
  MIN_SCROLL_INTERVALS,
  MIN_SCROLL_PERCENT,
} from "@/lib/keeper-progress";
import { PRIMARY_ROOM_SLUG } from "@/lib/rooms";
import { toast } from "sonner";

const HEARTBEAT_INTERVAL_MS = 10_000;

function computeScrollPercent(): number {
  if (typeof window === "undefined" || typeof document === "undefined") return 0;
  const docEl = document.documentElement;
  const scrollTop = window.scrollY || docEl.scrollTop || 0;
  const viewportHeight = window.innerHeight || docEl.clientHeight || 0;
  const scrollHeight = docEl.scrollHeight || 0;
  if (scrollHeight <= viewportHeight) return 100;
  return Math.min(100, Math.round(((scrollTop + viewportHeight) / scrollHeight) * 100));
}

export function useReadingProgress(params: {
  roomSlug?: string;
  chapterId?: string;
  chapterNumber?: number;
}) {
  const { roomSlug = PRIMARY_ROOM_SLUG, chapterId, chapterNumber } = params;
  const [keeperUnlocked, setKeeperUnlocked] = useState(false);
  const maxScrollRef = useRef(0);
  const announcedRef = useRef(false);

  useEffect(() => {
    if (!chapterId || !chapterNumber) return;
    maxScrollRef.current = computeScrollPercent();
    announcedRef.current = false;
    setKeeperUnlocked(false);

    const onScroll = () => {
      const pct = computeScrollPercent();
      if (pct > maxScrollRef.current) {
        maxScrollRef.current = pct;
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });

    let cancelled = false;
    const sendHeartbeat = async (elapsedDeltaSeconds: number) => {
      if (cancelled || document.visibilityState === "hidden") return;
      onScroll();
      try {
        const visitorId = getOrCreateKeeperVisitorId();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (visitorId) headers["x-keeper-visitor"] = visitorId;
        if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;

        const res = await fetch("/api/keeper/progress", {
          method: "POST",
          headers,
          body: JSON.stringify({
            roomSlug,
            chapterId,
            chapterNumber,
            scrollPercent: maxScrollRef.current,
            elapsedDeltaSeconds,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          completed?: boolean;
          newlyCompleted?: boolean;
        };
        if (data.completed) {
          setKeeperUnlocked(true);
          if (data.newlyCompleted && !announcedRef.current) {
            announcedRef.current = true;
            toast.success(
              `Chapter ${chapterNumber} added to The Keeper's memory for your journey.`,
            );
          }
        }
      } catch {
        // Non-blocking background progress sync
      }
    };

    // Initial checkpoint at 0s, then periodic heartbeats every 10s
    void sendHeartbeat(0);
    const timer = window.setInterval(() => {
      void sendHeartbeat(HEARTBEAT_INTERVAL_MS / 1000);
    }, HEARTBEAT_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.removeEventListener("scroll", onScroll);
      window.clearInterval(timer);
    };
  }, [roomSlug, chapterId, chapterNumber]);

  return {
    keeperUnlocked,
    requirements: {
      minSeconds: MIN_READING_DURATION_SECONDS,
      minIntervals: MIN_SCROLL_INTERVALS,
      minScrollPercent: MIN_SCROLL_PERCENT,
    },
  };
}
