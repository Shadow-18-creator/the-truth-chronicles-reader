import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Palette } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  normalizeSanctuaryThemeId,
  SANCTUARY_THEMES,
  type SanctuaryThemeId,
} from "@/lib/sanctuary-themes";
import { updateSanctuaryTheme } from "@/lib/room-setup.functions";

type SanctuaryThemePickerProps = {
  roomSlug: string;
  currentThemeId?: string | null;
};

/**
 * Allows a sanctuary owner or Super Admin to pick and save one of 10 uniform
 * Swift-mode themes applied across every page inside this sanctuary.
 */
export function SanctuaryThemePicker({ roomSlug, currentThemeId }: SanctuaryThemePickerProps) {
  const initial = normalizeSanctuaryThemeId(currentThemeId);
  const [selected, setSelected] = useState<SanctuaryThemeId>(initial);
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();
  const updateThemeFn = useServerFn(updateSanctuaryTheme);

  useEffect(() => {
    setSelected(initial);
  }, [initial]);

  const previewTheme = (id: SanctuaryThemeId) => {
    setSelected(id);
    if (typeof document !== "undefined") {
      const container = document.querySelector("[data-sanctuary-theme]");
      if (container instanceof HTMLElement) {
        container.dataset.sanctuaryTheme = id;
      }
      window.dispatchEvent(new CustomEvent("sanctuary:theme-preview", { detail: id }));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateThemeFn({ data: { roomSlug, themeId: selected } });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["sanctuary-room", roomSlug] }),
        qc.invalidateQueries({ queryKey: ["sanctuary-theme", roomSlug] }),
      ]);
      toast.success("Sanctuary theme saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save sanctuary theme.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-border/50 bg-card/50 p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold flex items-center gap-2">
            <Palette className="h-5 w-5 text-primary" />
            Sanctuary Theme (Swift Mode)
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Applies uniformly to all pages inside this sanctuary. Click any palette to preview it
            live.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving || selected === initial}
          className="bg-gold-gradient text-gold-foreground w-full sm:w-auto shrink-0"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Saving…
            </>
          ) : (
            "Save Theme"
          )}
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {SANCTUARY_THEMES.map((theme) => {
          const active = selected === theme.id;
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => previewTheme(theme.id)}
              className={`text-left rounded-xl border p-3.5 transition-all space-y-2.5 ${
                active
                  ? "border-primary ring-1 ring-primary/60 bg-primary/10"
                  : "border-border/50 bg-background/40 hover:border-primary/40"
              }`}
            >
              {/* Color palette swatch strip */}
              <div
                className="h-12 w-full rounded-lg border border-black/15 p-2 flex items-center justify-between"
                style={{ backgroundColor: theme.swatch.bg }}
              >
                <div
                  className="h-7 w-16 rounded-md border border-white/10 flex items-center justify-center text-[10px] font-display font-semibold"
                  style={{ backgroundColor: theme.swatch.card, color: theme.swatch.text }}
                >
                  Aa
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-4 w-4 rounded-full border border-white/20"
                    style={{ backgroundColor: theme.swatch.primary }}
                  />
                  <span
                    className="h-4 w-4 rounded-full border border-white/20"
                    style={{ backgroundColor: theme.swatch.accent }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-semibold text-sm text-foreground flex items-center gap-1.5">
                    {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                    <span>{theme.name}</span>
                  </span>
                </div>
                <Badge variant="outline" className="text-[10px] w-fit">
                  {theme.tone === "light" ? "Light" : theme.vibe}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2">
                {theme.description}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
