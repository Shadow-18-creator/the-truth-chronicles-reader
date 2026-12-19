import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Database,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Volume2,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { getErrorMessage } from "@/lib/errors";
import type { ProvisioningStep } from "@/lib/room-provisioning.server";
import {
  getVaultOverview,
  provisionSanctuaryVault,
  rotateVaultMasterKeys,
  triggerSanctuarySync,
} from "@/lib/room-vault.functions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/admin/vault")({
  validateSearch: (s: { room?: unknown }): { room?: string } => ({
    room: typeof s.room === "string" ? s.room : undefined,
  }),
  head: () => ({
    meta: [{ title: "Admin Vault & Provisioning" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminVaultPage,
});

function AdminVaultPage() {
  const { room: initialRoomSlug } = Route.useSearch();
  const { user, isSuperAdmin, loading } = useAuth();
  const qc = useQueryClient();
  const overviewFn = useServerFn(getVaultOverview);
  const provisionFn = useServerFn(provisionSanctuaryVault);
  const syncFn = useServerFn(triggerSanctuarySync);
  const rotateFn = useServerFn(rotateVaultMasterKeys);

  const { data: rooms = [], isLoading: loadingRooms } = useQuery({
    queryKey: ["admin-vault-overview", user?.id],
    enabled: !!user,
    queryFn: () => overviewFn(),
  });

  const [selectedSlug, setSelectedSlug] = useState("");
  const [aiProvider, setAiProvider] = useState<"openai" | "gemini">("openai");
  const [aiApiKey, setAiApiKey] = useState("");
  const [elevenLabsApiKey, setElevenLabsApiKey] = useState("");
  const [elevenLabsVoiceId, setElevenLabsVoiceId] = useState("");
  const [tinyfishApiKey, setTinyfishApiKey] = useState("");
  const [supabaseUrl, setSupabaseUrl] = useState("");
  const [supabasePublishableKey, setSupabasePublishableKey] = useState("");
  const [supabaseServiceRoleKey, setSupabaseServiceRoleKey] = useState("");

  const [provisioning, setProvisioning] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [showByokDb, setShowByokDb] = useState(false);

  const handleRotateKeys = async () => {
    setRotating(true);
    try {
      const res = await rotateFn();
      await qc.invalidateQueries({ queryKey: ["admin-vault-overview"] });
      if (res.failed.length > 0) {
        toast.error(
          `Rotated ${res.rotated} row(s) to v${res.activeVersion}, ${res.failed.length} failed.`,
        );
      } else {
        toast.success(
          `Key rotation complete (v${res.activeVersion}): ${res.rotated} rotated, ${res.skipped} already up-to-date.`,
        );
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Key rotation failed."));
    } finally {
      setRotating(false);
    }
  };
  const [pasteSnippet, setPasteSnippet] = useState("");
  const [steps, setSteps] = useState<ProvisioningStep[] | null>(null);

  const applyPastedConfig = (raw: string) => {
    setPasteSnippet(raw);
    if (!raw.trim()) return;
    const findVal = (keys: string[]) => {
      for (const k of keys) {
        const envMatch = raw.match(new RegExp(`^${k}\\s*=\\s*["']?([^"'\\r\\n]+)["']?`, "m"));
        if (envMatch?.[1]) return envMatch[1].trim();
        const jsonMatch = raw.match(new RegExp(`"${k}"\\s*:\\s*"([^"]+)"`, "i"));
        if (jsonMatch?.[1]) return jsonMatch[1].trim();
      }
      return "";
    };
    const u = findVal(["SUPABASE_URL", "VITE_SUPABASE_URL"]);
    const p = findVal(["SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY", "ANON_KEY"]);
    const s = findVal(["SUPABASE_SERVICE_ROLE_KEY", "SERVICE_ROLE_KEY"]);
    const o = findVal(["OPENAI_API_KEY", "GEMINI_API_KEY", "AI_API_KEY"]);
    const e = findVal(["ELEVENLABS_API_KEY"]);
    const v = findVal(["ELEVENLABS_VOICE_ID"]);
    if (u) {
      setSupabaseUrl(u);
      setShowByokDb(true);
    }
    if (p) {
      setSupabasePublishableKey(p);
      setShowByokDb(true);
    }
    if (s) {
      setSupabaseServiceRoleKey(s);
      setShowByokDb(true);
    }
    if (o) setAiApiKey(o);
    if (e) setElevenLabsApiKey(e);
    if (v) setElevenLabsVoiceId(v);
    if (u || p || s || o || e) toast.success("Parsed keys into form fields.");
  };

  useEffect(() => {
    if (!selectedSlug && rooms.length > 0) {
      const target =
        (initialRoomSlug ? rooms.find((r) => r.slug === initialRoomSlug) : undefined) ?? rooms[0];
      setSelectedSlug(target.slug);
      setAiProvider(target.aiProvider);
    }
  }, [rooms, selectedSlug, initialRoomSlug]);

  const activeRoom = rooms.find((r) => r.slug === selectedSlug);

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlug) return;
    setProvisioning(true);
    setSteps(null);
    try {
      const res = await provisionFn({
        data: {
          roomSlug: selectedSlug,
          aiProvider,
          aiApiKey: aiApiKey.trim() || undefined,
          elevenLabsApiKey: elevenLabsApiKey.trim() || undefined,
          elevenLabsVoiceId: elevenLabsVoiceId.trim() || undefined,
          tinyfishApiKey: tinyfishApiKey.trim() || undefined,
          supabaseUrl: supabaseUrl.trim() || undefined,
          supabasePublishableKey: supabasePublishableKey.trim() || undefined,
          supabaseServiceRoleKey: supabaseServiceRoleKey.trim() || undefined,
        },
      });
      setSteps(res.steps);
      setAiApiKey("");
      setElevenLabsApiKey("");
      setTinyfishApiKey("");
      setSupabaseUrl("");
      setSupabasePublishableKey("");
      setSupabaseServiceRoleKey("");
      await qc.invalidateQueries({ queryKey: ["admin-vault-overview"] });
      toast.success("Vault encrypted, dataset bootstrapped, and sanctuary activated!");
    } catch (err) {
      toast.error(getErrorMessage(err, "Provisioning failed."));
    } finally {
      setProvisioning(false);
    }
  };

  const handleManualSync = async () => {
    if (!selectedSlug) return;
    setSyncing(true);
    try {
      const res = await syncFn({ data: { roomSlug: selectedSlug } });
      await qc.invalidateQueries({ queryKey: ["admin-vault-overview"] });
      toast.success(
        res.skipped
          ? "Sanctuary already uses the main platform database."
          : `Synced ${res.syncedChapters} chapter(s) and ${res.syncedPersonas} persona(s).`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Sync failed."));
    } finally {
      setSyncing(false);
    }
  };

  if (loading || loadingRooms) {
    return (
      <div className="container mx-auto px-4 py-20 text-center text-muted-foreground">
        Opening encrypted Admin Vault…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container mx-auto px-4 py-20 max-w-md text-center space-y-4">
        <ShieldCheck className="h-10 w-10 text-primary mx-auto" />
        <h1 className="font-display text-3xl">Admin Vault</h1>
        <p className="text-sm text-muted-foreground">Sign in to manage sanctuary secrets.</p>
        <Button asChild className="bg-gold-gradient text-gold-foreground">
          <Link to="/auth" search={{ next: "/admin/vault" }}>
            Sign in
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-12 max-w-5xl space-y-8">
      <header className="border-b border-border/40 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-primary text-xs font-sans tracking-[0.3em] uppercase mb-2 flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" /> Encrypted Multi-Tenant Keyring
          </p>
          <h1 className="font-display text-3xl sm:text-4xl text-glow">
            Admin Vault &amp; Provisioning Agent
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Store per-sanctuary secrets encrypted with AES-256-GCM. Submitting automatically
            validates, bootstraps the author dataset, syncs published content, and activates the
            sanctuary.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isSuperAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={rotating}
              onClick={() => void handleRotateKeys()}
            >
              <KeyRound className="h-3.5 w-3.5 mr-1.5 text-primary" />
              {rotating ? "Rotating…" : "Rotate Master Keys"}
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link to="/admin">Back to Scriptorium</Link>
          </Button>
        </div>
      </header>

      {rooms.length === 0 ? (
        <div className="rounded-xl border border-border/40 bg-card/40 p-8 text-center space-y-3">
          <p className="text-muted-foreground">You do not own any sanctuaries yet.</p>
          <Button asChild variant="outline">
            <Link to="/create-sanctuary">Create a Sanctuary</Link>
          </Button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-[300px_1fr] gap-8 items-start">
          {/* Left: Per-Author Sanctuary Key Status */}
          <aside className="space-y-3">
            <p className="text-xs font-sans uppercase tracking-widest text-muted-foreground">
              Sanctuaries &amp; Key Status
            </p>
            {rooms.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setSelectedSlug(r.slug);
                  setAiProvider(r.aiProvider);
                  setSteps(null);
                }}
                className={`w-full text-left rounded-xl border p-4 transition-all space-y-2 ${
                  selectedSlug === r.slug
                    ? "border-primary bg-primary/10 shadow-md"
                    : "border-border/50 bg-card/40 hover:border-primary/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm truncate">{r.title}</span>
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${
                      r.status === "published"
                        ? "border-emerald-500/40 text-emerald-400"
                        : "border-amber-500/40 text-amber-400"
                    }`}
                  >
                    {r.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground truncate">Author: {r.authorName}</p>
                <div className="flex flex-wrap gap-1 pt-1">
                  <Badge variant="secondary" className="text-[10px]">
                    DB: {r.connected ? "Custom" : "Platform"}
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    AI: {r.aiConfigured ? r.aiProvider : "Unset"}
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    Voice: {r.voiceConfigured ? "Ready" : "Unset"}
                  </Badge>
                </div>
              </button>
            ))}
          </aside>

          {/* Right: Vault Form & Provisioning Agent Pipeline */}
          {activeRoom && (
            <div className="space-y-6">
              <div className="rounded-xl border border-border/50 bg-card/50 p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl">{activeRoom.title}</h2>
                  <p className="text-xs text-muted-foreground">
                    Leave a secret blank to preserve its saved encrypted value.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={syncing}
                    onClick={() => void handleManualSync()}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${syncing ? "animate-spin" : ""}`} />
                    Sync Now
                  </Button>
                  <Button asChild size="sm" variant="secondary">
                    <Link to="/sanctuary/$roomSlug" params={{ roomSlug: activeRoom.slug }}>
                      <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Enter
                    </Link>
                  </Button>
                </div>
              </div>

              {activeRoom.lastRun && (
                <div className="rounded-xl border border-border/50 bg-card/40 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-sans uppercase tracking-widest text-muted-foreground">
                        Last Provisioning / Sync Run
                      </span>
                      <Badge
                        variant="outline"
                        className={
                          activeRoom.lastRun.status === "succeeded"
                            ? "border-emerald-500/40 text-emerald-400"
                            : "border-destructive/40 text-destructive"
                        }
                      >
                        {activeRoom.lastRun.status}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      Synced {activeRoom.lastRun.synced_chapters} chapter(s) &amp;{" "}
                      {activeRoom.lastRun.synced_personas} persona(s) &bull;{" "}
                      {new Date(activeRoom.lastRun.created_at).toLocaleString()}
                    </p>
                    {activeRoom.lastRun.error_message && (
                      <p className="text-destructive">{activeRoom.lastRun.error_message}</p>
                    )}
                  </div>
                </div>
              )}

              <form
                onSubmit={handleProvision}
                className="rounded-2xl border border-border/50 bg-card/40 p-6 space-y-6"
              >
                <div className="rounded-lg border border-border/40 bg-muted/20 p-3 space-y-1.5">
                  <Label className="text-xs">Quick Import (Paste .env or JSON snippet)</Label>
                  <Input
                    value={pasteSnippet}
                    onChange={(e) => applyPastedConfig(e.target.value)}
                    placeholder="Paste SUPABASE_URL=... OPENAI_API_KEY=... ELEVENLABS_API_KEY=..."
                    className="font-mono text-xs bg-background/60"
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-display text-lg">
                      <Database className="h-4 w-4 text-primary" />
                      <span>Author Storage Mode</span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-xs h-7"
                      onClick={() => setShowByokDb((v) => !v)}
                    >
                      {showByokDb ? "Hide BYOK Database" : "Host on My Own Supabase (BYOK)"}
                    </Button>
                  </div>
                  {!showByokDb && (
                    <p className="text-xs text-muted-foreground">
                      Using <strong>Platform-Allocated Storage</strong> (Zero-Key Quick Start).
                      Toggle BYOK above anytime to migrate your data to your own Supabase project;
                      readers stream via ephemeral server memory without permanent storage on our
                      DB.
                    </p>
                  )}
                  {showByokDb && (
                    <div className="grid sm:grid-cols-2 gap-3 pt-1">
                      <div className="sm:col-span-2">
                        <Label className="text-xs">Author Supabase URL</Label>
                        <Input
                          value={supabaseUrl}
                          onChange={(e) => setSupabaseUrl(e.target.value)}
                          placeholder="https://your-author-project.supabase.co"
                          className="mt-1 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Publishable / Anon Key</Label>
                        <Input
                          type="password"
                          value={supabasePublishableKey}
                          onChange={(e) => setSupabasePublishableKey(e.target.value)}
                          placeholder="eyJ... or sb_publishable_..."
                          className="mt-1 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Service Role Key</Label>
                        <Input
                          type="password"
                          value={supabaseServiceRoleKey}
                          onChange={(e) => setSupabaseServiceRoleKey(e.target.value)}
                          placeholder="eyJ... or sb_secret_..."
                          className="mt-1 font-mono text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-3 pt-4 border-t border-border/40">
                  <div className="flex items-center gap-2 font-display text-lg">
                    <KeyRound className="h-4 w-4 text-primary" />
                    <span>AI Companion &amp; Research Keys</span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs">AI Provider</Label>
                      <Select
                        value={aiProvider}
                        onValueChange={(v: "openai" | "gemini") => setAiProvider(v)}
                      >
                        <SelectTrigger className="mt-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="openai">OpenAI (GPT-4o / 4o-mini)</SelectItem>
                          <SelectItem value="gemini">Google Gemini</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs">AI API Key</Label>
                      <Input
                        type="password"
                        value={aiApiKey}
                        onChange={(e) => setAiApiKey(e.target.value)}
                        placeholder={
                          activeRoom.aiConfigured ? "Saved (leave blank to keep)" : "sk-..."
                        }
                        className="mt-1 font-mono text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Label className="text-xs">TinyFish API Key (Optional Web Research)</Label>
                      <Input
                        type="password"
                        value={tinyfishApiKey}
                        onChange={(e) => setTinyfishApiKey(e.target.value)}
                        placeholder={
                          activeRoom.tinyfishConfigured ? "Saved (leave blank to keep)" : "tf-..."
                        }
                        className="mt-1 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-4 border-t border-border/40">
                  <div className="flex items-center gap-2 font-display text-lg">
                    <Volume2 className="h-4 w-4 text-primary" />
                    <span>ElevenLabs Voice (Optional)</span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs">ElevenLabs API Key</Label>
                      <Input
                        type="password"
                        value={elevenLabsApiKey}
                        onChange={(e) => setElevenLabsApiKey(e.target.value)}
                        placeholder={
                          activeRoom.voiceConfigured ? "Saved (leave blank to keep)" : "xi-..."
                        }
                        className="mt-1 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Voice ID</Label>
                      <Input
                        value={elevenLabsVoiceId}
                        onChange={(e) => setElevenLabsVoiceId(e.target.value)}
                        placeholder="onwK4e9ZLuTAKqWW03F9"
                        className="mt-1 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={provisioning}
                  className="w-full bg-gold-gradient text-gold-foreground font-semibold py-5"
                >
                  {provisioning ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Provisioning &amp; Activating Sanctuary…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 mr-2" />
                      Save Keys, Provision Dataset &amp; Activate
                    </>
                  )}
                </Button>
              </form>

              {steps && (
                <div className="rounded-xl border border-primary/40 bg-card/60 p-5 space-y-3">
                  <p className="font-display text-lg">Provisioning Agent Report</p>
                  <div className="space-y-2">
                    {steps.map((s, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 text-sm">
                        {s.status === "done" ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p className="font-medium text-foreground">{s.label}</p>
                          <p className="text-xs text-muted-foreground">{s.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
