import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/lib/auth-context";
import { getHeaderProfile } from "@/lib/profile.functions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Moon,
  BookOpen,
  MessagesSquare,
  Bookmark,
  ShieldCheck,
  LogOut,
  UserCircle2,
  Search,
  Pencil,
  Eye,
  Sparkles,
  Zap,
  Menu,
} from "lucide-react";
import { SeekerAvatar } from "@/components/SeekerAvatar";
import { useUiMode } from "@/lib/ui-mode";

const navItems = [
  { to: "/explore", label: "Sanctuaries", icon: Sparkles },
  {
    to: "/sanctuary/the-boy-who-saw-the-truth",
    label: "The Boy Who Saw The Truth",
    icon: BookOpen,
  },
  { to: "/sanctuary/chronicles-of-the-astral-veil", label: "Astral Veil", icon: Moon },
  { to: "/chat", label: "Halls", icon: MessagesSquare },
  { to: "/bookmarks", label: "Bookmarks", icon: Bookmark },
  { to: "/users", label: "Seekers", icon: Search },
];

export function SiteHeader() {
  const { user, isAdmin, isSuperAdmin, signOut } = useAuth();
  const { mode, toggleMode } = useUiMode();
  const fetchHeaderProfile = useServerFn(getHeaderProfile);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data: profile } = useQuery({
    queryKey: ["header-profile", user?.id],
    enabled: !!user,
    staleTime: 0,
    queryFn: () => fetchHeaderProfile(),
  });

  return (
    <header className="sticky top-0 z-40 border-b border-border/40 backdrop-blur-xl bg-background/70">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link to="/" className="flex items-center gap-2.5 group">
          <Moon className="h-5 w-5 text-primary group-hover:rotate-12 transition-transform" />
          <div className="flex flex-col">
            <span className="font-display text-base md:text-lg tracking-[0.12em] uppercase text-glow leading-tight font-bold">
              Truth Chronicles Reader App
            </span>
            <span className="text-[10px] tracking-widest text-muted-foreground uppercase font-sans">
              Author Sanctuary Platform
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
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
                to="/admin"
                className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-sans transition-colors ${
                  pathname.startsWith("/admin")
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
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Open navigation menu"
                className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-md border border-border/60 bg-muted/40 text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
              >
                <Menu className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60 md:hidden">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <DropdownMenuItem key={item.to} asChild>
                    <Link to={item.to} className="cursor-pointer">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  </DropdownMenuItem>
                );
              })}
              {(isSuperAdmin || isAdmin) && <DropdownMenuSeparator />}
              {isSuperAdmin && (
                <DropdownMenuItem asChild>
                  <Link to="/super-admin" className="cursor-pointer text-primary font-medium">
                    <ShieldCheck className="h-4 w-4" />
                    Super Admin
                  </Link>
                </DropdownMenuItem>
              )}
              {isAdmin && (
                <>
                  <DropdownMenuItem asChild>
                    <Link to="/admin" className="cursor-pointer">
                      <ShieldCheck className="h-4 w-4" />
                      Scriptorium
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/admin/train-watcher" className="cursor-pointer">
                      <Eye className="h-4 w-4" />
                      Train Watcher
                    </Link>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            type="button"
            onClick={toggleMode}
            title={
              mode === "astral"
                ? "Switch to Swift Mode (fast, low-power)"
                : "Switch to Astral Mode (immersive gold & blue)"
            }
            aria-label={mode === "astral" ? "Switch to Swift Mode" : "Switch to Astral Mode"}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-sans transition-colors ${
              mode === "astral"
                ? "border-primary/60 bg-primary/15 text-primary"
                : "border-border/60 bg-muted/40 text-muted-foreground hover:text-foreground hover:border-primary/40"
            }`}
          >
            {mode === "astral" ? (
              <>
                <Sparkles className="h-3 w-3" />
                <span className="hidden sm:inline">Astral</span>
              </>
            ) : (
              <>
                <Zap className="h-3 w-3" />
                <span className="hidden sm:inline">Swift</span>
              </>
            )}
          </button>
          {user ? (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    aria-label="Your profile"
                    className="relative h-9 w-9 rounded-full overflow-hidden border border-primary/30 flex items-center justify-center text-muted-foreground hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <SeekerAvatar
                      style={profile?.avatar_style}
                      imageUrl={profile?.avatar_url}
                      alt="Your profile portrait"
                      className="h-full w-full"
                      glyphClassName="text-lg"
                    />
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
                    <Link to="/create-sanctuary" className="cursor-pointer">
                      <Sparkles className="h-4 w-4" />
                      Create sanctuary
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
              <Button
                size="sm"
                className="bg-gold-gradient text-gold-foreground hover:opacity-90 font-sans"
              >
                Enter
              </Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
