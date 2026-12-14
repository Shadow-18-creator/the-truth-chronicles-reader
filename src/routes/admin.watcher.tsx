import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { VOICES } from "@/lib/watcher-voices";
import {
  Eye,
  Upload,
  ArrowLeft,
  X,
  ImagePlus,
  Sparkles,
  Save,
  Database,
  Volume2,
  Link as LinkIcon,
  History,
  RotateCcw,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

export const Route = createFileRoute("/admin/watcher")({
  head: () => ({
    meta: [
      { title: "Train the Watcher — Scriptorium" },
      {
        name: "description",
        content:
          "Author-only page for updating the Watcher's lore, image training references, avatar, and ElevenLabs voice.",
      },
      { property: "og:title", content: "Train the Watcher — Scriptorium" },
      {
        property: "og:description",
        content: "Update the Watcher's stored text lore, image references, avatar, and voice.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminWatcher,
});

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

function AdminWatcher() {
  const { user, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  useEffect(() => {
    // Don't auto-redirect — show a friendly gate so the user knows why the page is empty.
  }, [loading, user, navigate]);

  const { data: cfg, refetch } = useQuery({
    queryKey: ["watcher-config-admin"],
    enabled: !!user && isAdmin,
    queryFn: async () => {
      const { data } = await supabase.from("watcher_config").select("*").maybeSingle();
      return data;
    },
  });

  const { data: history, refetch: refetchHistory } = useQuery({
    queryKey: ["watcher-history"],
    enabled: !!user && isAdmin,
    queryFn: async () => {
      const { data } = await supabase
        .from("watcher_training_history")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      return data ?? [];
    },
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [voiceId, setVoiceId] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [lore, setLore] = useState("");
  const [includeChapters, setIncludeChapters] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingTraining, setUploadingTraining] = useState(false);
  const trainingImages: string[] = (cfg?.training_images as string[] | null) ?? [];

  useEffect(() => {
    if (!cfg) return;
    setName(cfg.name ?? "");
    setTagline(cfg.tagline ?? "");
    setVoiceId(cfg.voice_id ?? "");
    setSystemPrompt(cfg.system_prompt ?? "");
    setLore(cfg.lore ?? "");
    setIncludeChapters(cfg.include_chapters ?? true);
  }, [cfg]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase
      .from("watcher_config")
      .update({
        name: name.trim() || "Watcher",
        tagline: tagline.trim(),
        voice_id: voiceId.trim(),
        system_prompt: systemPrompt.trim() || "You are the Watcher.",
        lore: lore.trim(),
        include_chapters: includeChapters,
        training_images: trainingImages,
      })
      .eq("id", true);
    setSaving(false);
    if (error) toast.error(error.message);
    else {
      if (note.trim()) {
        const latest = await supabase
          .from("watcher_training_history")
          .select("id")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (latest.data?.id) {
          await supabase
            .from("watcher_training_history")
            .update({ note: note.trim() })
            .eq("id", latest.data.id);
        }
      }
      setNote("");
      toast.success("Watcher training data saved.");
      refetch();
      refetchHistory();
      qc.invalidateQueries({ queryKey: ["watcher-config-public"] });
    }
  };

  const restoreSnapshot = async (snap: NonNullable<typeof history>[number]) => {
    if (
      !confirm(
        `Restore Watcher to the version from ${new Date(snap.created_at).toLocaleString()}? Current training data will be overwritten (a new history entry will be recorded).`,
      )
    )
      return;
    setRestoringId(snap.id);
    const imgs = Array.isArray(snap.training_images) ? (snap.training_images as string[]) : [];
    const { error } = await supabase
      .from("watcher_config")
      .update({
        name: snap.name,
        tagline: snap.tagline,
        voice_id: snap.voice_id,
        system_prompt: snap.system_prompt,
        lore: snap.lore,
        include_chapters: snap.include_chapters,
        avatar_url: snap.avatar_url,
        training_images: imgs,
      })
      .eq("id", true);
    if (!error) {
      const latest = await supabase
        .from("watcher_training_history")
        .select("id")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latest.data?.id) {
        await supabase
          .from("watcher_training_history")
          .update({ note: `Restored from ${new Date(snap.created_at).toLocaleString()}` })
          .eq("id", latest.data.id);
      }
    }
    setRestoringId(null);
    if (error) toast.error(error.message);
    else {
      toast.success("Watcher restored to selected version.");
      refetch();
      refetchHistory();
      qc.invalidateQueries({ queryKey: ["watcher-config-public"] });
    }
  };

  const uploadAvatar = async (file: File) => {
    if (!ALLOWED.has(file.type)) {
      toast.error("Use JPG, PNG, or WebP.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Max 4 MB.");
      return;
    }
    setUploading(true);
    const ext = file.name.split(".").pop() || "jpg";
    const path = `watcher/avatar-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (upErr) {
      toast.error(upErr.message);
      setUploading(false);
      return;
    }
    const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
    const { error } = await supabase
      .from("watcher_config")
      .update({ avatar_url: pub.publicUrl })
      .eq("id", true);
    setUploading(false);
    if (error) toast.error(error.message);
    else {
      toast.success("New avatar saved for the Watcher.");
      refetch();
      qc.invalidateQueries({ queryKey: ["watcher-config-public"] });
    }
  };

  const uploadTrainingImage = async (file: File) => {
    if (!ALLOWED.has(file.type)) {
      toast.error("Use JPG, PNG, or WebP.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Max 4 MB.");
      return;
    }
    setUploadingTraining(true);
    const ext = file.name.split(".").pop() || "jpg";
    const path = `watcher/training-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: false, contentType: file.type });
    if (upErr) {
      toast.error(upErr.message);
      setUploadingTraining(false);
      return;
    }
    const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
    const next = [...trainingImages, pub.publicUrl];
    const { error } = await supabase
      .from("watcher_config")
      .update({ training_images: next })
      .eq("id", true);
    setUploadingTraining(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Training image stored for the Watcher.");
      refetch();
      qc.invalidateQueries({ queryKey: ["watcher-config-public"] });
    }
  };

  const removeTrainingImage = async (url: string) => {
    const next = trainingImages.filter((u) => u !== url);
    const { error } = await supabase
      .from("watcher_config")
      .update({ training_images: next })
      .eq("id", true);
    if (error) toast.error(error.message);
    else {
      refetch();
      qc.invalidateQueries({ queryKey: ["watcher-config-public"] });
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-20 max-w-xl text-center text-muted-foreground">
        <Eye className="h-8 w-8 text-primary mx-auto mb-3 animate-pulse" />
        <p className="font-body italic">Summoning the Watcher's training hall…</p>
      </div>
    );
  }
  if (!user) {
    return (
      <div className="container mx-auto px-4 py-20 max-w-xl text-center">
        <Eye className="h-10 w-10 text-primary mx-auto mb-4" />
        <h1 className="font-display text-4xl text-glow mb-3">Train the Watcher</h1>
        <p className="text-muted-foreground font-body italic mb-6">
          You must sign in with the author account to open the training hall.
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-3">
          <Button asChild className="bg-gold-gradient text-gold-foreground">
            <Link to="/auth" search={{ next: "/admin/watcher" }}>
              Sign in
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/">Back to home</Link>
          </Button>
        </div>
      </div>
    );
  }
  if (!isAdmin) {
    return (
      <div className="container mx-auto px-4 py-20 max-w-xl text-center">
        <Eye className="h-10 w-10 text-primary mx-auto mb-4" />
        <h1 className="font-display text-4xl text-glow mb-3">Train the Watcher</h1>
        <p className="text-muted-foreground font-body italic mb-6">
          This page opens only for the account that has claimed authorship. Claim it on your
          profile, then return here.
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-3">
          <Button asChild className="bg-gold-gradient text-gold-foreground">
            <Link to="/profile">Claim authorship</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/">Back to home</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-12 max-w-3xl">
      <Link
        to="/admin"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-6"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Scriptorium
      </Link>

      <header className="text-center mb-10">
        <Eye className="h-8 w-8 text-primary mx-auto mb-3" />
        <h1 className="font-display text-5xl text-glow">Train the Watcher</h1>
        <p className="text-muted-foreground italic font-body mt-2">
          Store and update the Watcher's text lore, image references, avatar, and voice.
        </p>
        <p className="text-xs text-muted-foreground mt-3 font-sans">
          <Sparkles className="h-3 w-3 inline mr-1 text-primary" />
          AI mind: <span className="text-primary">Google Gemini 3.6 Flash</span> through Lovable AI
          · Voice: <span className="text-primary">ElevenLabs</span>
        </p>
      </header>

      <section className="grid md:grid-cols-3 gap-3 mb-8">
        <div className="rounded-lg border border-border/40 bg-card/40 p-4">
          <Database className="h-5 w-5 text-primary mb-2" />
          <p className="font-display">Training data</p>
          <p className="text-xs text-muted-foreground">
            Saved in the site backend and updated when you press Save.
          </p>
        </div>
        <div className="rounded-lg border border-border/40 bg-card/40 p-4">
          <Volume2 className="h-5 w-5 text-primary mb-2" />
          <p className="font-display">Voice option</p>
          <p className="text-xs text-muted-foreground">
            Choose an ElevenLabs voice below or paste your own voice ID.
          </p>
        </div>
        <div className="rounded-lg border border-border/40 bg-card/40 p-4">
          <LinkIcon className="h-5 w-5 text-primary mb-2" />
          <p className="font-display">Direct page</p>
          <Link to="/admin/watcher" className="text-xs text-primary underline">
            /admin/watcher
          </Link>
        </div>
      </section>

      <section className="rounded-xl border border-border/40 bg-card/60 p-6 mb-8 flex items-center gap-6">
        {cfg?.avatar_url ? (
          <img
            src={cfg.avatar_url}
            alt="Watcher"
            className="h-24 w-24 rounded-full object-cover border-2 border-primary/40"
          />
        ) : (
          <div className="h-24 w-24 rounded-full border-2 border-primary/40 bg-card flex items-center justify-center">
            <Eye className="h-10 w-10 text-primary" />
          </div>
        )}
        <div className="flex-1">
          <p className="font-display text-lg">{cfg?.name}</p>
          <p className="text-xs text-muted-foreground mb-1">
            Avatar option — shown to readers on Talk to Watcher
          </p>
          <label className="inline-flex items-center gap-2 mt-2 text-sm cursor-pointer text-primary hover:underline">
            <Upload className="h-4 w-4" />
            {uploading ? "Uploading…" : "Upload / change Watcher avatar"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadAvatar(f);
              }}
            />
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-border/40 bg-card/60 p-6 mb-8">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="font-display text-xl">Training images</h2>
            <p className="text-xs text-muted-foreground italic font-body">
              Stored image references: character portraits, maps, sigils, scenes.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-sm cursor-pointer px-3 py-2 rounded-md bg-gold-gradient text-gold-foreground">
            <ImagePlus className="h-4 w-4" />
            {uploadingTraining ? "Uploading…" : "Add image"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadTrainingImage(f);
                e.currentTarget.value = "";
              }}
            />
          </label>
        </div>
        {trainingImages.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6 italic">
            No images yet. Add character portraits or scenes so the Watcher can recognize them.
          </p>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
            {trainingImages.map((url) => (
              <div
                key={url}
                className="relative group aspect-square rounded-lg overflow-hidden border border-border/40"
              >
                <img src={url} alt="Training reference" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeTrainingImage(url)}
                  aria-label="Remove training image"
                  className="absolute top-1 right-1 h-6 w-6 rounded-full bg-background/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-destructive hover:text-destructive-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <form onSubmit={save} className="rounded-xl border border-border/40 bg-card/60 p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl">Text training data</h2>
            <p className="text-xs text-muted-foreground">
              Last stored update:{" "}
              {cfg?.updated_at ? new Date(cfg.updated_at).toLocaleString() : "not saved yet"}
            </p>
          </div>
          <Button
            type="submit"
            disabled={saving}
            className="bg-gold-gradient text-gold-foreground shrink-0"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving…" : "Save / update"}
          </Button>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs uppercase tracking-widest text-muted-foreground">Name</Label>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="bg-input/40 mt-1"
            />
          </div>
          <div>
            <Label className="text-xs uppercase tracking-widest text-muted-foreground">
              Voice selector (ElevenLabs)
            </Label>
            <select
              value={voiceId}
              onChange={(e) => setVoiceId(e.target.value)}
              className="w-full bg-input/40 border border-border/40 rounded-md h-10 px-3 mt-1 font-sans text-sm"
              aria-label="ElevenLabs voice"
            >
              {VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
              {voiceId && !VOICES.some((v) => v.id === voiceId) && (
                <option value={voiceId}>Custom ({voiceId})</option>
              )}
            </select>
          </div>
        </div>

        <div>
          <Label className="text-xs uppercase tracking-widest text-muted-foreground">Tagline</Label>
          <Input
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className="bg-input/40 mt-1"
          />
        </div>

        <div>
          <Label className="text-xs uppercase tracking-widest text-muted-foreground">
            Custom voice ID (optional override)
          </Label>
          <Input
            value={voiceId}
            onChange={(e) => setVoiceId(e.target.value)}
            placeholder="Paste an ElevenLabs voice ID"
            className="bg-input/40 mt-1 font-mono text-xs"
          />
        </div>

        <div>
          <Label className="text-xs uppercase tracking-widest text-muted-foreground">
            Personality (system prompt)
          </Label>
          <Textarea
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            rows={5}
            className="bg-input/40 mt-1 font-body"
          />
        </div>

        <div>
          <Label className="text-xs uppercase tracking-widest text-muted-foreground">
            Stored training lore — events, characters, secrets, timelines
          </Label>
          <Textarea
            value={lore}
            onChange={(e) => setLore(e.target.value)}
            rows={14}
            placeholder="Everything you write here is fed to the Watcher as canonical truth. Paste character bios, world rules, unpublished spoilers you want it to know, etc."
            className="bg-input/40 mt-1 font-body"
          />
          <p className="text-xs text-muted-foreground mt-1 italic">
            This text is stored as the Watcher's training data and can be updated anytime.
          </p>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={includeChapters}
            onChange={(e) => setIncludeChapters(e.target.checked)}
          />
          Also feed all published chapters to the Watcher
        </label>

        <div>
          <Label className="text-xs uppercase tracking-widest text-muted-foreground">
            Note for this save (optional)
          </Label>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder='e.g. "Added Chapter 7 spoilers" — shown in history'
            className="bg-input/40 mt-1"
          />
        </div>

        <Button type="submit" disabled={saving} className="bg-gold-gradient text-gold-foreground">
          <Save className="h-4 w-4" />
          {saving ? "Saving…" : "Save / update Watcher training data"}
        </Button>
      </form>

      <section className="rounded-xl border border-border/40 bg-card/60 p-6 mt-8">
        <div className="flex items-center gap-2 mb-1">
          <History className="h-5 w-5 text-primary" />
          <h2 className="font-display text-2xl">Training history</h2>
        </div>
        <p className="text-xs text-muted-foreground italic font-body mb-4">
          Every save is recorded. Review past versions of the Watcher's lore, prompt, voice, and
          images — and restore any of them.
        </p>
        {!history || history.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6 italic">No history yet.</p>
        ) : (
          <ul className="space-y-3">
            {history.map((h) => {
              const imgs = Array.isArray(h.training_images) ? (h.training_images as string[]) : [];
              const isOpen = expandedId === h.id;
              const voiceName = VOICES.find((v) => v.id === h.voice_id)?.name ?? h.voice_id;
              return (
                <li key={h.id} className="rounded-lg border border-border/40 bg-background/30 p-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <p className="font-display text-sm">
                        {new Date(h.created_at).toLocaleString()}
                        {h.note && (
                          <span className="ml-2 text-primary italic font-body">— {h.note}</span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Voice: {voiceName} · {imgs.length} image{imgs.length === 1 ? "" : "s"} ·{" "}
                        {h.chapter_count} chapter{h.chapter_count === 1 ? "" : "s"} in scope ·
                        include chapters: {h.include_chapters ? "yes" : "no"}
                      </p>
                      {!isOpen && h.lore && (
                        <p className="text-xs text-muted-foreground mt-2 line-clamp-2 font-body">
                          {h.lore.slice(0, 240)}
                          {h.lore.length > 240 ? "…" : ""}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setExpandedId(isOpen ? null : h.id)}
                      >
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                        {isOpen ? "Hide" : "View"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="bg-gold-gradient text-gold-foreground"
                        disabled={restoringId === h.id}
                        onClick={() => restoreSnapshot(h)}
                      >
                        <RotateCcw className="h-4 w-4" />
                        {restoringId === h.id ? "Restoring…" : "Restore"}
                      </Button>
                    </div>
                  </div>
                  {isOpen && (
                    <div className="mt-4 space-y-3 border-t border-border/40 pt-4">
                      <div>
                        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
                          Name / tagline
                        </p>
                        <p className="text-sm font-body">
                          {h.name} — <span className="italic">{h.tagline}</span>
                        </p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
                          System prompt
                        </p>
                        <pre className="text-xs whitespace-pre-wrap font-body bg-input/30 rounded p-3">
                          {h.system_prompt}
                        </pre>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
                          Lore
                        </p>
                        <pre className="text-xs whitespace-pre-wrap font-body bg-input/30 rounded p-3 max-h-64 overflow-auto">
                          {h.lore || "(empty)"}
                        </pre>
                      </div>
                      {imgs.length > 0 && (
                        <div>
                          <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2">
                            Training images
                          </p>
                          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                            {imgs.map((url) => (
                              <div
                                key={url}
                                className="aspect-square rounded-md overflow-hidden border border-border/40"
                              >
                                <img
                                  src={url}
                                  alt="Historical training reference"
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
