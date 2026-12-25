import { Sparkles, Zap } from "lucide-react";
import { useUiMode } from "@/lib/ui-mode";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

/**
 * First-visit centered experience selector allowing readers to choose between
 * Swift Mode (default, low-power static UI) and Astral Mode (immersive gold/blue motion).
 */
export function UiModePicker() {
  const { hasChosen, recommendedMode, setMode } = useUiMode();

  if (hasChosen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ui-mode-picker-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-xl rounded-2xl border border-primary/40 bg-card/95 p-6 sm:p-8 shadow-2xl space-y-6">
        <header className="text-center space-y-2">
          <p className="text-[11px] font-sans uppercase tracking-[0.28em] text-primary">
            Welcome to The Truth Chronicles
          </p>
          <h2 id="ui-mode-picker-title" className="font-display text-2xl sm:text-3xl text-glow">
            Choose Your Experience
          </h2>
          <p className="text-sm font-body italic text-muted-foreground">
            You can switch modes instantaneously at any time from the header bar.
          </p>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => setMode("swift")}
            className="text-left rounded-xl border border-border/60 bg-muted/30 p-5 hover:border-primary/60 hover:bg-muted/50 transition-all space-y-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-foreground">
                <Zap className="h-4 w-4" />
              </span>
              {recommendedMode === "swift" && (
                <Badge variant="outline" className="text-[10px] border-primary/40 text-primary">
                  Recommended
                </Badge>
              )}
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold text-foreground">Swift Mode</h3>
              <p className="text-xs font-sans text-muted-foreground mt-1 leading-relaxed">
                Clean static navy &amp; gold interface built for maximum speed, low memory, and
                battery efficiency.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode("astral")}
            className="text-left rounded-xl border border-primary/40 bg-gradient-to-br from-primary/10 via-card to-accent/15 p-5 hover:border-primary hover:shadow-lg transition-all space-y-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-gold-gradient text-gold-foreground">
                <Sparkles className="h-4 w-4" />
              </span>
              {recommendedMode === "astral" && (
                <Badge variant="outline" className="text-[10px] border-primary/50 text-primary">
                  Recommended
                </Badge>
              )}
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold text-foreground">Astral Mode</h3>
              <p className="text-xs font-sans text-muted-foreground mt-1 leading-relaxed">
                Immersive gold &amp; blue atmosphere with drifting nebula washes, gold dust motes,
                and luminous glass depth.
              </p>
            </div>
          </button>
        </div>

        <div className="flex justify-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-xs text-muted-foreground"
            onClick={() => setMode("swift")}
          >
            Continue with Swift Mode (Default)
          </Button>
        </div>
      </div>
    </div>
  );
}
