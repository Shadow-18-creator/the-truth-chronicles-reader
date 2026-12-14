import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { MessagesSquare } from "lucide-react";

export const Route = createFileRoute("/chat")({
  head: () => ({
    meta: [
      { title: "The Halls — The Boy Who Saw The Truth" },
      {
        name: "description",
        content:
          "Gather in the mystical halls to discuss chapters, theorize, and meet fellow readers of the serial novel.",
      },
      { property: "og:title", content: "The Halls — The Boy Who Saw The Truth" },
      {
        property: "og:description",
        content: "Gather in the mystical halls to discuss chapters and meet fellow readers.",
      },
      { property: "og:url", content: "https://the-truth-chronicles-reader.lovable.app/chat" },
    ],
    links: [{ rel: "canonical", href: "https://the-truth-chronicles-reader.lovable.app/chat" }],
  }),
  component: ChatLayout,
});

function ChatLayout() {
  const { user, loading } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isRoom = pathname !== "/chat" && pathname.startsWith("/chat/");

  const { data: rooms } = useQuery({
    queryKey: ["chat-rooms", "global"],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("chat_rooms")
        .select("*")
        .eq("kind", "global")
        .order("name");
      return data ?? [];
    },
  });

  const iconFor = () => MessagesSquare;

  return (
    <div className="container mx-auto px-4 py-12 max-w-6xl">
      <header className="text-center mb-10">
        <p className="text-primary text-xs font-sans tracking-[0.3em] uppercase mb-3">
          Global Gathering Place
        </p>
        <h1 className="font-display text-5xl text-glow">Global Halls</h1>
        <p className="text-sm text-muted-foreground mt-2 font-body italic">
          Open community halls across the multiverse. Author chat rooms live inside each sanctuary.
        </p>
      </header>
      {!loading && !user && (
        <div className="rounded-lg border border-border/40 bg-card/40 p-8 text-center">
          <p className="font-body italic text-muted-foreground">
            Sign in to browse the halls and join conversations.
          </p>
          <Link
            to="/auth"
            search={{ next: "/chat" }}
            className="mt-4 inline-flex text-primary underline"
          >
            Sign in
          </Link>
        </div>
      )}
      {user && (
        <div className="grid md:grid-cols-[260px_1fr] gap-6">
          <aside className="rounded-lg border border-border/40 bg-card/40 p-3 h-fit">
            <p className="font-sans text-xs uppercase tracking-widest text-muted-foreground px-3 py-2">
              Rooms
            </p>
            <nav className="space-y-1">
              {rooms?.map((r) => {
                const Icon = iconFor();
                const active = pathname === `/chat/${r.slug}`;
                return (
                  <Link
                    key={r.id}
                    to="/chat/$slug"
                    params={{ slug: r.slug }}
                    className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-sans transition-colors ${active ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-muted/40"}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{r.name}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
          <section className="rounded-lg border border-border/40 bg-card/40 min-h-[60vh]">
            {isRoom ? (
              <Outlet />
            ) : (
              <div className="h-full flex items-center justify-center p-12 text-center">
                <p className="font-body italic text-muted-foreground">Choose a hall to enter.</p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
