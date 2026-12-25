import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type UiMode = "swift" | "astral";

export const UI_MODE_STORAGE_KEY = "ttc_ui_mode";

export function normalizeUiMode(value: string | null | undefined): UiMode | null {
  if (value === "swift" || value === "astral") return value;
  return null;
}

export function detectRecommendedUiMode(opts?: {
  prefersReducedMotion?: boolean;
  deviceMemoryGb?: number;
}): UiMode {
  const prefersReduced =
    opts?.prefersReducedMotion ??
    (typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (prefersReduced) return "swift";

  const mem =
    opts?.deviceMemoryGb ??
    (typeof navigator !== "undefined"
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      : undefined);
  if (typeof mem === "number" && mem > 0 && mem <= 4) return "swift";

  return "astral";
}

type UiModeContextValue = {
  mode: UiMode;
  hasChosen: boolean;
  recommendedMode: UiMode;
  setMode: (next: UiMode) => void;
  toggleMode: () => void;
  dismissPicker: () => void;
};

const UiModeContext = createContext<UiModeContextValue | null>(null);

function applyModeToDocument(mode: UiMode): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.uiMode = mode;
  }
}

export function UiModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<UiMode>("swift");
  const [hasChosen, setHasChosen] = useState(true);
  const [recommendedMode, setRecommendedMode] = useState<UiMode>("swift");

  useEffect(() => {
    const rec = detectRecommendedUiMode();
    setRecommendedMode(rec);

    let stored: UiMode | null = null;
    try {
      stored = normalizeUiMode(window.localStorage.getItem(UI_MODE_STORAGE_KEY));
    } catch {
      stored = null;
    }

    if (stored) {
      setModeState(stored);
      applyModeToDocument(stored);
      setHasChosen(true);
    } else {
      setModeState("swift");
      applyModeToDocument("swift");
      setHasChosen(false);
    }
  }, []);

  const setMode = useCallback((next: UiMode) => {
    setModeState(next);
    setHasChosen(true);
    applyModeToDocument(next);
    try {
      window.localStorage.setItem(UI_MODE_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, []);

  const toggleMode = useCallback(() => {
    setMode(mode === "astral" ? "swift" : "astral");
  }, [mode, setMode]);

  const dismissPicker = useCallback(() => {
    setMode(mode);
  }, [mode, setMode]);

  return (
    <UiModeContext.Provider
      value={{ mode, hasChosen, recommendedMode, setMode, toggleMode, dismissPicker }}
    >
      {children}
    </UiModeContext.Provider>
  );
}

export function useUiMode(): UiModeContextValue {
  const ctx = useContext(UiModeContext);
  if (!ctx) {
    throw new Error("useUiMode must be used within UiModeProvider");
  }
  return ctx;
}
