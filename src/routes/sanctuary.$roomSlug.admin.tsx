import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchRoomBySlug } from "@/lib/rooms";
import { createRoomChapter, deleteRoomChapter, getRoomChapters } from "@/lib/room-data.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Plus, Trash2, BookOpen } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/sanctuary/$roomSlug/admin")({
  component: SanctuaryScriptorium,
});

function SanctuaryScriptorium() {
  const { roomSlug } = useParams({ from: "/sanctuary/$roomSlug/admin" });
  const qc = useQueryClient();
  const { user } = useAuth();
  const fetchChapters = useServerFn(getRoomChapters);
  const createChapter = useServerFn(createRoomChapter);
  const removeChapter = useServerFn(deleteRoomChapter);

  const { data: room } = useQuery({
    queryKey: ["sanctuary-room", roomSlug],
    queryFn: () => fetchRoomBySlug(roomSlug),
  });

  const { data: chapters = [], refetch } = useQuery({
    queryKey: ["sanctuary-chapters", roomSlug],
    queryFn: () => fetchChapters({ data: { roomSlug } }),
  });
  const isOwner = Boolean(user && room?.author_id === user.id);

  const [createOpen, setCreateOpen] = useState(false);
  const [number, setNumber] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");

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

    try {
      await createChapter({
        data: {
          roomSlug,
          number: nextNum,
          slug: finalSlug,
          title: title.trim(),
          summary: summary.trim(),
          content: content.trim(),
        },
      });
      toast.success(`Chapter ${nextNum}: "${title}" published to ${room?.title}.`);
      setTitle("");
      setNumber("");
      setSlug("");
      setSummary("");
      setContent("");
      setCreateOpen(false);
      await qc.invalidateQueries({ queryKey: ["sanctuary-chapters", roomSlug] });
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not publish the chapter.");
    }
  };

  const handleDeleteChapter = async (id: string, chTitle: string) => {
    if (!confirm(`Are you sure you want to delete "${chTitle}"?`)) return;
    try {
      await removeChapter({ data: { roomSlug, chapterId: id } });
      toast.success(`Chapter removed from ${room?.title}.`);
      await qc.invalidateQueries({ queryKey: ["sanctuary-chapters", roomSlug] });
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the chapter.");
    }
  };

  if (!room) return null;

  return (
    <div className="container mx-auto px-4 py-12 max-w-5xl">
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
            Scriptorium & Lore Forge
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Private author workshop for <strong>{room.author_name}</strong>. Write new scrolls,
            manage lore, and govern this chamber.
          </p>
        </div>

        {isOwner && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button className="bg-gold-gradient text-gold-foreground font-semibold flex items-center gap-2 shadow-md">
                <Plus className="h-4 w-4" /> Scribe New Chapter
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-display text-xl">
                  Scribe New Chapter for {room.title}
                </DialogTitle>
              </DialogHeader>
              <form onSubmit={handleScribeChapter} className="space-y-4 pt-2">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="num">Chapter Number</Label>
                    <Input
                      id="num"
                      type="number"
                      value={number}
                      onChange={(e) => setNumber(e.target.value)}
                      placeholder={`${chapters.length + 1}`}
                    />
                  </div>
                  <div>
                    <Label htmlFor="slug">Custom URL Slug (optional)</Label>
                    <Input
                      id="slug"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      placeholder="e.g. whispers-of-the-veil"
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="chTitle">Chapter Title</Label>
                  <Input
                    id="chTitle"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. The Seventh Cipher"
                    required
                  />
                </div>

                <div>
                  <Label htmlFor="chSummary">Chapter Summary / Lore Note</Label>
                  <Input
                    id="chSummary"
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Short synopsis for seekers and The Keeper…"
                  />
                </div>

                <div>
                  <Label htmlFor="chContent">Full Written Chapter Text</Label>
                  <Textarea
                    id="chContent"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Inscribe the chapter text here. Use double newlines for paragraph breaks…"
                    rows={10}
                    required
                  />
                </div>

                <DialogFooter className="pt-2">
                  <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" className="bg-gold-gradient text-gold-foreground">
                    Publish to Sanctuary
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Scriptorium Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 my-8">
        <div className="p-5 rounded-xl border border-border/50 bg-card/40">
          <div className="text-xs text-muted-foreground uppercase tracking-wider font-sans">
            Published Chapters
          </div>
          <div className="text-3xl font-display font-bold text-primary mt-1">{chapters.length}</div>
          <div className="text-xs text-muted-foreground mt-1">
            Available to readers in this room
          </div>
        </div>

        <div className="p-5 rounded-xl border border-border/50 bg-card/40">
          <div className="text-xs text-muted-foreground uppercase tracking-wider font-sans">
            Room Companion
          </div>
          <div className="text-3xl font-display font-bold text-foreground mt-1">Grounded</div>
          <div className="text-xs text-muted-foreground mt-1">
            Keeper reads this room's published chapters
          </div>
        </div>

        <div className="p-5 rounded-xl border border-border/50 bg-card/40">
          <div className="text-xs text-muted-foreground uppercase tracking-wider font-sans">
            Sanctuary Sovereign
          </div>
          <div className="text-3xl font-display font-bold text-foreground mt-1">
            {room.author_name}
          </div>
          <div className="text-xs text-muted-foreground mt-1">Author role active</div>
        </div>
      </div>

      {/* Chapter Ledger Table */}
      <div className="space-y-4">
        <h2 className="font-display text-xl font-bold">Chapter Ledger</h2>
        <div className="divide-y divide-border/40 rounded-xl border border-border/50 bg-card/30 overflow-hidden">
          {chapters.map((ch) => (
            <div
              key={ch.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-card/60 transition-colors"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-sans text-primary uppercase tracking-widest font-semibold">
                    Chapter {ch.number}
                  </span>
                  <span className="text-xs text-muted-foreground">&bull;</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(ch.published_at).toLocaleDateString()}
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold text-foreground mt-0.5">
                  {ch.title}
                </h3>
                {ch.summary && (
                  <p className="text-xs text-muted-foreground italic mt-1 line-clamp-1">
                    {ch.summary}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button asChild size="sm" variant="outline">
                  <Link
                    to="/sanctuary/$roomSlug/chapters/$chapterSlug"
                    params={{ roomSlug, chapterSlug: ch.slug }}
                  >
                    <BookOpen className="h-3.5 w-3.5 mr-1" /> View Reader
                  </Link>
                </Button>
                {isOwner && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDeleteChapter(ch.id, ch.title)}
                    className="text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
