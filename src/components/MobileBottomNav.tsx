import { Link, useRouterState } from "@tanstack/react-router";
import { BookOpen, Bot, Eye, MessagesSquare } from "lucide-react";

const mobileTabs = [
  { to: "/chapters", label: "Read", icon: BookOpen },
  { to: "/characters/chat", label: "Characters", icon: Bot },
  { to: "/watcher", label: "Keeper", icon: Eye },
  { to: "/chat", label: "Halls", icon: MessagesSquare },
] as const;

/**
 * Sticky 4-tab bottom navigation bar for mobile viewports,
 * giving the reader an app-like thumb navigation experience.
 */
export function MobileBottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border/50 bg-background/90 backdrop-blur-xl pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_rgba(0,0,0,0.45)]"
    >
      <div className="grid grid-cols-4 h-16">
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const active = pathname.startsWith(tab.to);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-sans transition-colors ${
                active
                  ? "text-primary font-medium"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-gold-gradient shadow-[0_0_12px_rgba(212,175,55,0.65)]"
                />
              )}
              <Icon className={`h-5 w-5 transition-transform ${active ? "scale-110" : ""}`} />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
