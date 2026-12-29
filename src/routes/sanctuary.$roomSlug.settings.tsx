import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchRoomBySlug } from "@/lib/rooms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Settings, KeyRound, Database, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { useServerFn } from "@tanstack/react-start";
import { SanctuaryThemePicker } from "@/components/SanctuaryThemePicker";
import { getSanctuaryTheme } from "@/lib/room-setup.functions";
import {
  clearRoomIntegration,
  getRoomIntegrationStatus,
  saveRoomIntegration,
} from "@/lib/room-integration.functions";

export const Route = createFileRoute("/sanctuary/$roomSlug/settings")({
  component: SanctuarySettingsPage,
});

function SanctuarySettingsPage() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/settings" });
  const { user, isSuperAdmin } = useAuth();
  const queryClient = useQueryClient();
  const saveIntegration = useServerFn(saveRoomIntegration);
  const clearIntegration = useServerFn(clearRoomIntegration);
  const fetchIntegrationStatus = useServerFn(getRoomIntegrationStatus);
  const getThemeFn = useServerFn(getSanctuaryTheme);

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: savedTheme } = useQuery({
    queryKey: ["sanctuary-theme", roomSlug],
    queryFn: () => getThemeFn({ data: { roomSlug } }),
    enabled: Boolean(room),
    staleTime: 30_000,
  });

  const isOwner = Boolean(
    user &&
    (room?.author_id === user.id || (isSuperAdmin && roomSlug === "the-boy-who-saw-the-truth")),
  );
  const canEditTheme = Boolean(user && (room?.author_id === user.id || isSuperAdmin));
  const { data: integrationStatus, isLoading: checkingIntegrations } = useQuery({
    queryKey: ["room-integration-status", roomSlug],
    queryFn: () => fetchIntegrationStatus({ data: { roomSlug } }),
    enabled: isOwner,
  });

  const [aiProvider, setAiProvider] = useState<"openai" | "gemini">("openai");
  const [aiKey, setAiKey] = useState("");
  const [elevenLabsKey, setElevenLabsKey] = useState("");
  const [elevenLabsVoiceId, setElevenLabsVoiceId] = useState("");
  const [customSupabaseUrl, setCustomSupabaseUrl] = useState("");
  const [customSupabasePublishableKey, setCustomSupabasePublishableKey] = useState("");
  const [customSupabaseServiceRoleKey, setCustomSupabaseServiceRoleKey] = useState("");

  useEffect(() => {
    if (integrationStatus?.aiProvider) setAiProvider(integrationStatus.aiProvider);
  }, [integrationStatus?.aiProvider]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) {
      toast.error("Only this room's author can manage integrations.");
      return;
    }

    try {
      await saveIntegration({
        data: {
          roomSlug,
          aiProvider,
          aiApiKey: aiKey.trim() || undefined,
          elevenLabsApiKey: elevenLabsKey.trim() || undefined,
          elevenLabsVoiceId: elevenLabsVoiceId.trim() || undefined,
          supabaseUrl: customSupabaseUrl.trim() || undefined,
          supabasePublishableKey: customSupabasePublishableKey.trim() || undefined,
          supabaseServiceRoleKey: customSupabaseServiceRoleKey.trim() || undefined,
        },
      });
      setAiKey("");
      setElevenLabsKey("");
      setCustomSupabaseUrl("");
      setCustomSupabasePublishableKey("");
      setCustomSupabaseServiceRoleKey("");
      await queryClient.invalidateQueries({ queryKey: ["room-integration-status", roomSlug] });
      toast.success(`Integrations saved securely for ${room?.title}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save room integrations.");
    }
  };

  const handleClear = async () => {
    if (!isOwner) return;
    try {
      await clearIntegration({ data: { roomSlug } });
      setAiKey("");
      setElevenLabsKey("");
      setElevenLabsVoiceId("");
      setCustomSupabaseUrl("");
      setCustomSupabasePublishableKey("");
      setCustomSupabaseServiceRoleKey("");
      await queryClient.invalidateQueries({ queryKey: ["room-integration-status", roomSlug] });
      toast.success("Room integrations removed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not clear room integrations.");
    }
  };

  if (!room) return null;

  return (
    <div className="container mx-auto px-4 py-12 max-w-3xl">
      <div className="border-b border-border/40 pb-6 mb-8">
        <div className="flex items-center gap-2 mb-1">
          <Badge variant="outline" className="text-xs text-primary border-primary/40">
            {room.title}
          </Badge>
          <Badge className="bg-primary/20 text-primary text-[11px] border-primary/30">
            Host Configuration
          </Badge>
        </div>
        <h1 className="font-display text-3xl font-bold text-glow flex items-center gap-2.5">
          <Settings className="h-7 w-7 text-primary" />
          Sanctuary Settings & API Keys
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Connect this room to its own Supabase project and optional AI/voice providers.
        </p>
      </div>

      {!isOwner && !canEditTheme ? (
        <div className="rounded-xl border border-border/40 bg-card/40 p-6 text-sm text-muted-foreground">
          Only the room's owner or a Super Admin can configure this sanctuary.
        </div>
      ) : (
        <div className="space-y-8">
          {canEditTheme && (
            <SanctuaryThemePicker
              roomSlug={roomSlug}
              currentThemeId={savedTheme?.themeId ?? room?.theme_id}
            />
          )}
          {isOwner && (
            <form onSubmit={handleSave} className="space-y-8">
              <div className="rounded-xl border border-border/40 bg-card/40 p-4 text-sm">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${integrationStatus?.connected ? "bg-emerald-400" : "bg-amber-400"}`}
                  />
                  <strong>
                    {checkingIntegrations
                      ? "Checking connection…"
                      : integrationStatus?.connected
                        ? "Room database connected"
                        : "Room database not connected"}
                  </strong>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Secrets are encrypted on the server and never returned to this page. Leave a key
                  blank to keep its saved value; enter a new value to rotate it.
                </p>
              </div>

              {/* Section 1: AI Provider & Keys */}
              <div className="p-6 rounded-2xl border border-border/50 bg-card/40 space-y-4">
                <div className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
                  <KeyRound className="h-5 w-5 text-primary" />
                  <span>AI Brain & Companion Keys</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Connect the AI provider this room's Keeper will use. A room-specific key is
                  required before the sanctuary can be published.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <Label htmlFor="provider">AI Provider</Label>
                    <Select
                      value={aiProvider}
                      onValueChange={(v: "openai" | "gemini") => setAiProvider(v)}
                    >
                      <SelectTrigger id="provider" className="mt-1">
                        <SelectValue placeholder="Select Provider" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="openai">OpenAI (GPT-4o / GPT-4o-mini)</SelectItem>
                        <SelectItem value="gemini">Google Gemini (Gemini 1.5 / 2.0)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="aiKey">API Key</Label>
                    <Input
                      id="aiKey"
                      type="password"
                      value={aiKey}
                      onChange={(e) => setAiKey(e.target.value)}
                      placeholder="sk-..."
                      className="mt-1"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {integrationStatus?.aiConfigured
                      ? "An AI key is configured."
                      : "No room-specific AI key is configured yet."}
                  </p>
                </div>
              </div>

              {/* Section 2: ElevenLabs Voice Keys */}
              <div className="p-6 rounded-2xl border border-border/50 bg-card/40 space-y-4">
                <div className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
                  <Volume2 className="h-5 w-5 text-primary" />
                  <span>Keeper Spoken Voice (ElevenLabs)</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Empower this room's Keeper to speak with a distinct synthesized voice.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <Label htmlFor="elevenKey">ElevenLabs API Key</Label>
                    <Input
                      id="elevenKey"
                      type="password"
                      value={elevenLabsKey}
                      onChange={(e) => setElevenLabsKey(e.target.value)}
                      placeholder={
                        integrationStatus?.voiceConfigured
                          ? "Saved — enter to replace"
                          : "xi-api-key..."
                      }
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <Label htmlFor="voiceId">Voice ID</Label>
                    <Input
                      id="voiceId"
                      value={elevenLabsVoiceId}
                      onChange={(e) => setElevenLabsVoiceId(e.target.value)}
                      placeholder="e.g. 21m00Tcm4TlvDq8ikWAM"
                      className="mt-1"
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {integrationStatus?.voiceConfigured
                    ? "Voice is configured."
                    : "Voice is optional."}
                </p>
              </div>

              {/* Room database connection */}
              <div className="p-6 rounded-2xl border border-border/50 bg-card/40 space-y-4">
                <div className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
                  <Database className="h-5 w-5 text-primary" />
                  <span>Room Database Connection</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Each room uses its own Supabase project. Use a project URL, publishable/anon key,
                  and service role key. The service role key is encrypted and used only by
                  server-side room adapters.
                </p>
                <p className="text-xs text-muted-foreground">
                  Before connecting, run the repository's <code>supabase/room-template.sql</code> in
                  that project.
                </p>
                <p className="text-xs text-amber-300">
                  The service role key grants full database access. Use a dedicated project for this
                  sanctuary; removing the connection does not revoke the key at Supabase.
                </p>

                <div className="grid grid-cols-1 gap-4 pt-2">
                  <div>
                    <Label htmlFor="supaUrl">Custom Supabase URL</Label>
                    <Input
                      id="supaUrl"
                      value={customSupabaseUrl}
                      onChange={(e) => setCustomSupabaseUrl(e.target.value)}
                      placeholder="https://xyz.supabase.co"
                      className="mt-1"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="supaKey">Publishable / anon key</Label>
                      <Input
                        id="supaKey"
                        type="password"
                        value={customSupabasePublishableKey}
                        onChange={(e) => setCustomSupabasePublishableKey(e.target.value)}
                        placeholder={
                          integrationStatus?.connected
                            ? "Saved — enter to replace"
                            : "sb_publishable_..."
                        }
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="supaServiceKey">Service role key</Label>
                      <Input
                        id="supaServiceKey"
                        type="password"
                        value={customSupabaseServiceRoleKey}
                        onChange={(e) => setCustomSupabaseServiceRoleKey(e.target.value)}
                        placeholder={
                          integrationStatus?.connected
                            ? "Saved — enter to replace"
                            : "Service role key"
                        }
                        className="mt-1"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClear}
                  disabled={!integrationStatus?.connected}
                  className="text-xs text-muted-foreground"
                >
                  Remove room integrations
                </Button>

                <Button
                  type="submit"
                  className="bg-gold-gradient text-gold-foreground font-semibold px-8 shadow-md"
                >
                  Save & Verify Connections
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
