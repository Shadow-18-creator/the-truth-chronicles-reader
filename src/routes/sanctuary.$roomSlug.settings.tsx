import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { fetchRoomBySlug, getRoomSettings, saveRoomSettings, type RoomSettings } from "@/lib/rooms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Settings, KeyRound, Database, Mail, Volume2, Sparkles, Check } from "lucide-react";
import { useState, useEffect } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/sanctuary/$roomSlug/settings")({
  component: SanctuarySettingsPage,
});

function SanctuarySettingsPage() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/settings" });

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const [aiProvider, setAiProvider] = useState<"openai" | "gemini">("openai");
  const [aiKey, setAiKey] = useState("");
  const [elevenLabsKey, setElevenLabsKey] = useState("");
  const [elevenLabsVoiceId, setElevenLabsVoiceId] = useState("");
  const [authorEmail, setAuthorEmail] = useState("");
  const [customSupabaseUrl, setCustomSupabaseUrl] = useState("");
  const [customSupabaseKey, setCustomSupabaseKey] = useState("");

  useEffect(() => {
    const s = getRoomSettings(roomSlug);
    if (s.aiProvider) setAiProvider(s.aiProvider);
    if (s.aiKey) setAiKey(s.aiKey);
    if (s.elevenLabsKey) setElevenLabsKey(s.elevenLabsKey);
    if (s.elevenLabsVoiceId) setElevenLabsVoiceId(s.elevenLabsVoiceId);
    if (s.authorEmail) setAuthorEmail(s.authorEmail);
    if (s.customSupabaseUrl) setCustomSupabaseUrl(s.customSupabaseUrl);
    if (s.customSupabaseKey) setCustomSupabaseKey(s.customSupabaseKey);
  }, [roomSlug]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const settings: RoomSettings = {
      roomSlug,
      aiProvider,
      aiKey: aiKey.trim() || undefined,
      elevenLabsKey: elevenLabsKey.trim() || undefined,
      elevenLabsVoiceId: elevenLabsVoiceId.trim() || undefined,
      authorEmail: authorEmail.trim() || undefined,
      customSupabaseUrl: customSupabaseUrl.trim() || undefined,
      customSupabaseKey: customSupabaseKey.trim() || undefined,
    };

    saveRoomSettings(settings);
    toast.success(`Sanctuary host keys and settings saved for ${room?.title}!`);
  };

  const handleClear = () => {
    setAiKey("");
    setElevenLabsKey("");
    setElevenLabsVoiceId("");
    setAuthorEmail("");
    setCustomSupabaseUrl("");
    setCustomSupabaseKey("");
    saveRoomSettings({ roomSlug, aiProvider: "openai" });
    toast.success("Settings cleared. Inheriting shared platform defaults.");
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
          Configure independent AI keys, custom database credentials, and author email for this specific sanctuary.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-8">
        {/* Section 1: AI Provider & Keys */}
        <div className="p-6 rounded-2xl border border-border/50 bg-card/40 space-y-4">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
            <KeyRound className="h-5 w-5 text-primary" />
            <span>AI Brain & Companion Keys</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Connect your own API key for this room's Keeper and Watcher. If omitted, the room uses shared platform keys.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <Label htmlFor="provider">AI Provider</Label>
              <Select value={aiProvider} onValueChange={(v: "openai" | "gemini") => setAiProvider(v)}>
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
                placeholder="xi-api-key..."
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
        </div>

        {/* Section 3: Author Gmail / Notification ID */}
        <div className="p-6 rounded-2xl border border-border/50 bg-card/40 space-y-4">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
            <Mail className="h-5 w-5 text-primary" />
            <span>Author Notification Email / Gmail</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Enter your author email for subscriber updates and reader discussion notifications.
          </p>

          <div>
            <Label htmlFor="email">Author Gmail / Email</Label>
            <Input
              id="email"
              type="email"
              value={authorEmail}
              onChange={(e) => setAuthorEmail(e.target.value)}
              placeholder="author@gmail.com"
              className="mt-1"
            />
          </div>
        </div>

        {/* Section 4: Dedicated Database (Optional) */}
        <div className="p-6 rounded-2xl border border-border/50 bg-card/40 space-y-4">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
            <Database className="h-5 w-5 text-primary" />
            <span>Dedicated Database (Optional)</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Leave blank to use the unified Truth Chronicles database, or provide custom Supabase credentials if this room is hosted on an independent database instance.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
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

            <div>
              <Label htmlFor="supaKey">Custom Publishable / Anon Key</Label>
              <Input
                id="supaKey"
                type="password"
                value={customSupabaseKey}
                onChange={(e) => setCustomSupabaseKey(e.target.value)}
                placeholder="sb_publishable_..."
                className="mt-1"
              />
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-between pt-4">
          <Button type="button" variant="outline" onClick={handleClear} className="text-xs text-muted-foreground">
            Clear Custom Keys (Use Platform Defaults)
          </Button>

          <Button type="submit" className="bg-gold-gradient text-gold-foreground font-semibold px-8 shadow-md">
            Save Sanctuary Settings
          </Button>
        </div>
      </form>
    </div>
  );
}
