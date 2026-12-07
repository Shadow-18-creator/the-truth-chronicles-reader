import { Link, useRouterState } from "@tanstack/react-router";
import { BookOpen, Bot, Eye, MessagesSquare } from "lucide-react";
import { getActiveSanctuarySlug } from "@/lib/rooms";

/**
 * Sticky 4-tab bottom navigation bar for mobile viewports,
 * giving the reader an app-like thumb navigation experience.
 */
export function MobileBottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const activeSlug = getActiveSanctuarySlug(pathname);

  const tabs = [
    {
      to: "/sanctuary/$roomSlug/chapters" as const,
      params: { roomSlug: activeSlug },
      label: "Read",
      icon: BookOpen,
      active: pathname.includes("/chapters"),
    },
    {
      to: "/sanctuary/$roomSlug/characters" as const,
      params: { roomSlug: activeSlug },
      label: "Characters",
      icon: Bot,
      active: pathname.includes("/characters"),
    },
    {
      to: "/sanctuary/$roomSlug/keeper" as const,
      params: { roomSlug: activeSlug },
      label: "Keeper",
      icon: Eye,
      active: pathname.includes("/keeper") || pathname.startsWith("/watcher"),
    },
    {
      to: "/chat" as const,
      params: undefined,
      label: "Halls",
      icon: MessagesSquare,
      active: pathname.startsWith("/chat"),
    },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border/50 bg-background/90 backdrop-blur-xl pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_rgba(0,0,0,0.45)]"
    >
      <div className="grid grid-cols-4 h-16">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.active;
          return (
            <Link
              key={tab.label}
              to={tab.to}
              params={tab.params as never}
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
