import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/lib/auth-context";
import { createRoomForAuthor } from "@/lib/room-setup.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export const Route = createFileRoute("/create-sanctuary")({
  component: CreateSanctuaryPage,
});

function CreateSanctuaryPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const createRoom = useServerFn(createRoomForAuthor);
  const [title, setTitle] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [genre, setGenre] = useState("Fantasy");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      void navigate({ to: "/auth", search: { next: "/create-sanctuary" } });
    }
  }, [loading, user, navigate]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || saving) return;
    const roomSlug =
      slug.trim() ||
      title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    setSaving(true);
    try {
      const room = await createRoom({
        data: { title, authorName, slug: roomSlug, description, genre },
      });
      toast.success("Your draft sanctuary is ready. Connect its services to publish it.");
      await navigate({ to: "/sanctuary/$roomSlug/settings", params: { roomSlug: room.slug } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create your sanctuary.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="container mx-auto px-4 py-20 text-center">Loading…</div>;
  if (!user) return null;

  return (
    <div className="container mx-auto max-w-xl px-4 py-16">
      <div className="rounded-xl border border-border/40 bg-card/60 p-8">
        <h1 className="font-display text-3xl text-glow">Create your sanctuary</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This creates a private draft owned by your account. It becomes public after its room
          database is connected.
        </p>
        <form onSubmit={submit} className="mt-8 space-y-5">
          <div>
            <Label htmlFor="room-title">Room / novel title</Label>
            <Input
              id="room-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              minLength={2}
              maxLength={120}
            />
          </div>
          <div>
            <Label htmlFor="author-name">Author name</Label>
            <Input
              id="author-name"
              value={authorName}
              onChange={(event) => setAuthorName(event.target.value)}
              required
              minLength={2}
              maxLength={80}
            />
          </div>
          <div>
            <Label htmlFor="room-slug">URL slug (optional)</Label>
            <Input
              id="room-slug"
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              placeholder="generated-from-title"
              maxLength={80}
            />
          </div>
          <div>
            <Label htmlFor="room-genre">Genre</Label>
            <Input
              id="room-genre"
              value={genre}
              onChange={(event) => setGenre(event.target.value)}
              maxLength={80}
            />
          </div>
          <div>
            <Label htmlFor="room-description">Description (optional)</Label>
            <Textarea
              id="room-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={600}
              rows={4}
            />
          </div>
          <Button
            type="submit"
            disabled={saving}
            className="w-full bg-gold-gradient text-gold-foreground"
          >
            {saving ? "Creating…" : "Create draft sanctuary"}
          </Button>
        </form>
      </div>
    </div>
  );
}
