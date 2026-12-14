import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

/**
 * Reusable hook for playing TTS audio from a POST endpoint (e.g. `/api/keeper/tts`).
 * Manages loading/playing state and revokes object URLs on cleanup.
 */
export function useTtsPlayer(endpoint: string) {
  const [speakingKey, setSpeakingKey] = useState<string | number | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stop = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setSpeakingKey(null);
    setLoadingKey(null);
  };

  useEffect(() => stop, []);

  const play = async (key: string | number, payload: Record<string, unknown>) => {
    if (speakingKey === key) {
      stop();
      return;
    }
    stop();
    setLoadingKey(key);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        toast.error((await res.text()).trim() || "Voice narration is unavailable.");
        setLoadingKey(null);
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const audio = new Audio(url);
      audioRef.current = audio;
      setLoadingKey(null);
      setSpeakingKey(key);
      const cleanup = () => {
        URL.revokeObjectURL(url);
        setSpeakingKey(null);
        audioRef.current = null;
      };
      audio.onended = cleanup;
      audio.onerror = cleanup;
      await audio.play();
    } catch {
      toast.error("Could not play voice narration.");
      setLoadingKey(null);
      setSpeakingKey(null);
    }
  };

  return { speakingKey, loadingKey, play, stop };
}
