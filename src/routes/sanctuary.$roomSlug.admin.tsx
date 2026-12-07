import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchRoomBySlug, fetchRoomChapters, saveRoomChapter, deleteRoomChapter, type RoomChapter } from "@/lib/rooms";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { ScriptoriumWatcher } from "@/components/ScriptoriumWatcher";
import { AdminPersonaDrawer } from "@/components/AdminPersonaDrawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Plus, Trash2, Eye, BookOpen, Languages, Bot } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/sanctuary/$roomSlug/admin")({
  component: SanctuaryScriptorium,
});

function SanctuaryScriptorium() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/admin" });
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const isPrimarySanctuary = roomSlug === "the-boy-who-saw-the-truth";

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: chapters = [], refetch } = useQuery({
    queryKey: ["sanctuary-chapters", roomSlug],
    queryFn: () => fetchRoomChapters(roomSlug),
  });

  const [number, setNumber] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [publishNow, setPublishNow] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleScribeChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      toast.error("Please provide both a title and written content.");
      return;
    }

    const nextNum = parseInt(number) || chapters.length + 1;
    const finalSlug =
      slug.trim() ||
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    setSaving(true);
    try {
      if (isPrimarySanctuary && isAdmin) {
        const { error } = await supabase.from("chapters").insert({
          number: nextNum,
          slug: finalSlug,
          title: title.trim(),
          summary: summary.trim() || null,
          content: content.trim(),
          published_at: publishNow ? new Date().toISOString() : null,
        });
        if (error) {
          toast.error(error.message);
          return;
        }
        qc.invalidateQueries({ queryKey: ["admin-chapters"] });
        qc.invalidateQueries({ queryKey: ["latest-chapters"] });
        qc.invalidateQueries({ queryKey: ["chapters", "all"] });
      } else {
        const newChapter: RoomChapter = {
          id: `${roomSlug}-ch-${Date.now()}`,
          room_slug: roomSlug,
          number: nextNum,
          slug: finalSlug,
          title: title.trim(),
          summary: summary.trim(),
          content: content.trim(),
          published_at: new Date().toISOString(),
        };
        saveRoomChapter(roomSlug, newChapter);
      }

      toast.success(`Chapter ${nextNum}: "${title}" scribed to ${room?.title}!`);
      setTitle("");
      setNumber("");
      setSlug("");
      setSummary("");
      setContent("");

      qc.invalidateQueries({ queryKey: ["sanctuary-chapters", roomSlug] });
      refetch();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteChapter = async (id: string, chTitle: string) => {
    if (!confirm(`Are you sure you want to delete "${chTitle}"?`)) return;
    if (isPrimarySanctuary && isAdmin && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id)) {
      const { error } = await supabase.from("chapters").delete().eq("id", id);
      if (error) {
        toast.error(error.message);
        return;
      }
      qc.invalidateQueries({ queryKey: ["admin-chapters"] });
      qc.invalidateQueries({ queryKey: ["latest-chapters"] });
      qc.invalidateQueries({ queryKey: ["chapters", "all"] });
    } else {
      deleteRoomChapter(roomSlug, id);
    }
    toast.success(`Chapter removed from ${room?.title}.`);
    qc.invalidateQueries({ queryKey: ["sanctuary-chapters", roomSlug] });
    refetch();
  };

  if (!room) return null;

  return (
    <div className="container mx-auto px-4 py-10 max-w-6xl space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/40 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="outline" className="text-xs text-primary border-primary/40">
              {room.title}
            </Badge>
            <Badge className="bg-primary/20 text-primary text-[11px] border-primary/30">
              Author Scriptorium
            </Badge>
          </div>
          <h1 className="font-display text-3xl font-bold text-glow flex items-center gap-2.5">
            <ShieldCheck className="h-7 w-7 text-primary" />
            Scriptorium &amp; Lore Forge
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Workshop for <strong>{room.author_name}</strong>. Scribe chapters, consult The Watcher to polish or summarize, and deploy character voices.
          </p>
        </div>
      </div>

      {/* Author Tools Row: Train Watcher, Character Personas, Translations */}
      <div className="grid sm:grid-cols-3 gap-4">
        <Link
          to="/admin/train-watcher"
          className="flex items-center justify-between rounded-xl border border-primary/40 bg-gold-gradient/5 hover:bg-primary/10 p-4 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Eye className="h-5 w-5 text-primary shrink-0" />
            <div>
              <p className="font-display text-base">Train the Watcher</p>
              <p className="text-xs text-muted-foreground font-body italic">Lore notebook, voice &amp; avatar</p>
            </div>
          </div>
          <span className="text-primary text-sm">→</span>
        </Link>

        <div className="flex flex-col justify-between gap-3 rounded-xl border border-primary/40 bg-card/60 p-4">
          <div className="flex items-center gap-2.5">
            <Bot className="h-5 w-5 text-primary shrink-0" />
            <div>
              <p className="font-display text-base">Character Personas</p>
              <p className="text-xs text-muted-foreground font-body italic">Compile AI + ElevenLabs voices</p>
            </div>
          </div>
          <AdminPersonaDrawer />
        </div>

        <Link
          to="/admin/translations"
          className="flex items-center justify-between rounded-xl border border-border/40 bg-card/40 hover:border-primary/50 hover:bg-card/70 p-4 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Languages className="h-5 w-5 text-primary shrink-0" />
            <div>
              <p className="font-display text-base">Review Translations</p>
              <p className="text-xs text-muted-foreground font-body italic">Approve &amp; edit translations</p>
            </div>
          </div>
          <span className="text-primary text-sm">→</span>
        </Link>
      </div>

      {/* Scribe Chapter Form + Live ScriptoriumWatcher Side-by-Side */}
      <div className="grid lg:grid-cols-[1fr_360px] gap-6 items-start">
        <form onSubmit={handleScribeChapter} className="rounded-xl border border-border/40 bg-card/60 p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-2xl flex items-center gap-2">
            <Plus className="h-5 w-5 text-primary" /> Scribe New Chapter
          </h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="num" className="text-xs uppercase tracking-widest text-muted-foreground">Number</Label>
              <Input
                id="num"
                type="number"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder={`${chapters.length + 1}`}
                className="bg-input/40 mt-1"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="chTitle" className="text-xs uppercase tracking-widest text-muted-foreground">Title</Label>
              <Input
                id="chTitle"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. The Seventh Cipher"
                className="bg-input/40 mt-1"
                required
              />
            </div>
          </div>
          <div>
            <Label htmlFor="slug" className="text-xs uppercase tracking-widest text-muted-foreground">Slug (optional)</Label>
            <Input
              id="slug"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="auto-from-title"
              className="bg-input/40 mt-1"
            />
          </div>
          <div>
            <Label htmlFor="chSummary" className="text-xs uppercase tracking-widest text-muted-foreground">Summary / Lore Note</Label>
            <Input
              id="chSummary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Short synopsis for seekers and The Keeper…"
              className="bg-input/40 mt-1"
            />
          </div>
          <div>
            <Label htmlFor="chContent" className="text-xs uppercase tracking-widest text-muted-foreground">
              Content (paragraphs separated by blank lines)
            </Label>
            <Textarea
              id="chContent"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Inscribe the chapter text here. Use The Watcher panel to polish, check lore, or summarize…"
              rows={12}
              className="bg-input/40 mt-1 font-body"
              required
            />
          </div>
          {isPrimarySanctuary && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={publishNow} onChange={(e) => setPublishNow(e.target.checked)} />
              Publish immediately
            </label>
          )}
          <Button type="submit" disabled={saving} className="bg-gold-gradient text-gold-foreground">
            {saving ? "Publishing…" : "Publish to Sanctuary"}
          </Button>
        </form>

        {/* Live Watcher Assistant (Polish, Lore Check, Summarize) */}
        <ScriptoriumWatcher key={roomSlug} draft={content} onUseText={setContent} />
      </div>

      {/* Chapter Ledger Table */}
      <div className="space-y-4">
        <h2 className="font-display text-xl font-bold">Chapter Ledger ({chapters.length})</h2>
        <div className="divide-y divide-border/40 rounded-xl border border-border/50 bg-card/30 overflow-hidden">
          {chapters.map((ch) => (
            <div key={ch.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-card/60 transition-colors">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-sans text-primary uppercase tracking-widest font-semibold">
                    Chapter {ch.number}
                  </span>
                  <span className="text-xs text-muted-foreground">&bull;</span>
                  <span className="text-xs text-muted-foreground">{new Date(ch.published_at).toLocaleDateString()}</span>
                </div>
                <h3 className="font-display text-lg font-bold text-foreground mt-0.5">{ch.title}</h3>
                {ch.summary && <p className="text-xs text-muted-foreground italic mt-1 line-clamp-1">{ch.summary}</p>}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button asChild size="sm" variant="outline">
                  <Link to="/sanctuary/$roomSlug/chapters/$chapterSlug" params={{ roomSlug, chapterSlug: ch.slug }}>
                    <BookOpen className="h-3.5 w-3.5 mr-1" /> View Reader
                  </Link>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleDeleteChapter(ch.id, ch.title)}
                  className="text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
