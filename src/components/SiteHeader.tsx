import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Moon, BookOpen, MessagesSquare, Bookmark, ShieldCheck, LogOut, UserCircle2, Search, Pencil, Eye, Bot, Menu, Sparkles } from "lucide-react";
import { SeekerAvatar } from "@/components/SeekerAvatar";
import { getActiveSanctuarySlug } from "@/lib/rooms";

function buildNavItems(activeSlug: string) {
  return [
    { to: "/explore" as const, params: undefined, label: "Sanctuaries", icon: Sparkles, match: "/explore" },
    { to: "/sanctuary/$roomSlug/chapters" as const, params: { roomSlug: activeSlug }, label: "Chapters", icon: BookOpen, match: "/chapters" },
    { to: "/sanctuary/$roomSlug/characters" as const, params: { roomSlug: activeSlug }, label: "Characters", icon: Bot, match: "/characters" },
    { to: "/chat" as const, params: undefined, label: "Halls", icon: MessagesSquare, match: "/chat" },
    { to: "/sanctuary/$roomSlug/keeper" as const, params: { roomSlug: activeSlug }, label: "The Keeper", icon: Eye, match: "/keeper" },
    { to: "/bookmarks" as const, params: undefined, label: "Bookmarks", icon: Bookmark, match: "/bookmarks" },
    { to: "/users" as const, params: undefined, label: "Seekers", icon: Search, match: "/users" },
  ];
}

export function SiteHeader() {
  const { user, isAdmin, isSuperAdmin, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const activeSlug = getActiveSanctuarySlug(pathname);
  const navItems = buildNavItems(activeSlug);
  const { data: profile } = useQuery({
    queryKey: ["header-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase.from("profiles").select("avatar_url, avatar_style").eq("id", user.id).maybeSingle();
      return data;
    },
  });

  return (
    <header className="sticky top-0 z-40 border-b border-border/40 backdrop-blur-xl bg-background/80">
      <div className="container mx-auto flex h-16 items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex items-center gap-2 min-w-0">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden h-10 w-10 shrink-0 text-muted-foreground hover:text-primary"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[280px] bg-card/95 border-border/50 backdrop-blur-xl flex flex-col p-5">
              <SheetHeader className="text-left border-b border-border/40 pb-4 mb-4">
                <SheetTitle className="flex items-center gap-2 font-display text-base tracking-[0.12em] uppercase text-glow">
                  <Moon className="h-4 w-4 text-primary shrink-0" />
                  <span>Navigation</span>
                </SheetTitle>
              </SheetHeader>

              <nav className="flex flex-col gap-1 flex-1 overflow-y-auto">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = pathname.includes(item.match);
                  return (
                    <Link
                      key={item.label}
                      to={item.to}
                      params={item.params as never}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 px-3 py-3 rounded-md text-sm font-sans transition-colors ${
                        active
                          ? "text-primary bg-primary/15 font-medium"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </Link>
                  );
                })}

                {isSuperAdmin && (
                  <Link
                    to="/super-admin"
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-3 rounded-md text-sm font-sans transition-colors ${
                      pathname.startsWith("/super-admin")
                        ? "text-primary bg-primary/15 font-medium"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                    }`}
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
                    Super Admin
                  </Link>
                )}

                {isAdmin && (
                  <>
                    <div className="my-2 border-t border-border/40" />
                    <p className="px-3 py-1 text-[10px] font-sans uppercase tracking-[0.25em] text-muted-foreground">Author</p>
                    <Link
                      to="/sanctuary/$roomSlug/admin"
                      params={{ roomSlug: activeSlug }}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 px-3 py-3 rounded-md text-sm font-sans transition-colors ${
                        pathname.includes("/admin") && pathname !== "/admin/train-watcher"
                          ? "text-primary bg-primary/15 font-medium"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                      }`}
                    >
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      Scriptorium
                    </Link>
                    <Link
                      to="/admin/train-watcher"
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 px-3 py-3 rounded-md text-sm font-sans transition-colors ${
                        pathname === "/admin/train-watcher"
                          ? "text-primary bg-primary/15 font-medium"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                      }`}
                    >
                      <Eye className="h-4 w-4 shrink-0" />
                      Train Watcher
                    </Link>
                  </>
                )}
              </nav>

              <div className="pt-4 border-t border-border/40">
                {user ? (
                  <div className="flex flex-col gap-1">
                    <Link
                      to="/profile"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-sans text-muted-foreground hover:text-foreground hover:bg-muted/40"
                    >
                      <UserCircle2 className="h-4 w-4" />
                      Your Profile
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        signOut();
                      }}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-sans text-destructive hover:bg-destructive/10 text-left"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign out
                    </button>
                  </div>
                ) : (
                  <Link to="/auth" onClick={() => setMobileOpen(false)} className="block">
                    <Button className="w-full bg-gold-gradient text-gold-foreground font-sans">
                      Enter / Sign In
                    </Button>
                  </Link>
                )}
              </div>
            </SheetContent>
          </Sheet>

          <Link to="/" className="flex items-center gap-2 group min-w-0">
            <Moon className="h-5 w-5 text-primary shrink-0 group-hover:rotate-12 transition-transform" />
            <div className="flex flex-col min-w-0">
              <span className="font-display text-sm sm:text-base md:text-lg tracking-[0.08em] sm:tracking-[0.12em] uppercase text-glow leading-tight font-bold truncate">
                Truth Chronicles
              </span>
              <span className="hidden sm:block text-[10px] tracking-widest text-muted-foreground uppercase font-sans truncate">
                Author Sanctuary Platform
              </span>
            </div>
          </Link>
        </div>

        <nav className="hidden md:flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname.includes(item.match);
            return (
              <Link
                key={item.label}
                to={item.to}
                params={item.params as never}
                className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-sans transition-colors ${
                  active
                    ? "text-primary bg-primary/10"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
          {isSuperAdmin && (
            <Link
              to="/super-admin"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-sans transition-all border border-primary/40 ${
                pathname.startsWith("/super-admin")
                  ? "text-gold-foreground bg-gold-gradient font-semibold shadow-sm"
                  : "text-primary hover:bg-primary/10"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Super Admin
            </Link>
          )}
          {isAdmin && (
            <>
            <Link
              to="/sanctuary/$roomSlug/admin"
              params={{ roomSlug: activeSlug }}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-sans transition-colors ${
                pathname.includes("/admin") && pathname !== "/admin/train-watcher"
                  ? "text-primary bg-primary/10"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              Scriptorium
            </Link>
            <Link
              to="/admin/train-watcher"
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-sans transition-colors ${
                pathname === "/admin/train-watcher"
                  ? "text-primary bg-primary/10"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
              }`}
            >
              <Eye className="h-4 w-4" />
              Train Watcher
            </Link>
            </>
          )}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    aria-label="Your profile"
                    className="relative h-9 w-9 rounded-full overflow-hidden border border-primary/30 flex items-center justify-center text-muted-foreground hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <SeekerAvatar style={profile?.avatar_style} imageUrl={profile?.avatar_url} alt="Your profile portrait" className="h-full w-full" glyphClassName="text-lg" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem asChild>
                    <Link to="/profile" className="cursor-pointer">
                      <UserCircle2 className="h-4 w-4" />
                      Profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/profile" search={{ edit: true }} className="cursor-pointer">
                      <Pencil className="h-4 w-4" />
                      Change Username
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/admin/train-watcher" className="cursor-pointer">
                      <Eye className="h-4 w-4" />
                      Train Watcher
                    </Link>
                  </DropdownMenuItem>
                  {isSuperAdmin && (
                    <DropdownMenuItem asChild>
                      <Link to="/super-admin" className="cursor-pointer font-medium text-primary">
                        <ShieldCheck className="h-4 w-4" />
                        Super Admin Hub
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {isAdmin && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild>
                        <Link to="/admin" className="cursor-pointer">
                          <ShieldCheck className="h-4 w-4" />
                          Scriptorium
                        </Link>
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={signOut}
                    className="cursor-pointer text-destructive focus:text-destructive"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <Link to="/auth">
              <Button size="sm" className="bg-gold-gradient text-gold-foreground hover:opacity-90 font-sans">
                Enter
              </Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}