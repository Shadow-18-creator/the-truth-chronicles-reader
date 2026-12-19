import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { ShieldCheck, Plus, ExternalLink, ArrowLeft, KeyRound, UserCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { fetchRooms } from "@/lib/rooms";
import {
  assignSanctuaryOwner,
  claimPrimarySanctuary,
  listRegisteredUsers,
  superAdminCreateSanctuary,
} from "@/lib/room-setup.functions";

export const Route = createFileRoute("/super-admin")({
  head: () => ({
    meta: [{ title: "Super Admin Platform Hub" }, { name: "robots", content: "noindex" }],
  }),
  component: SuperAdminPage,
});

function SuperAdminPage() {
  const { user, isSuperAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const listUsersFn = useServerFn(listRegisteredUsers);
  const createSanctuaryFn = useServerFn(superAdminCreateSanctuary);
  const assignOwnerFn = useServerFn(assignSanctuaryOwner);
  const claimPrimaryFn = useServerFn(claimPrimarySanctuary);

  useEffect(() => {
    if (!loading && (!user || !isSuperAdmin)) {
      navigate({ to: "/auth" });
    }
  }, [loading, user, isSuperAdmin, navigate]);

  const { data: rooms = [], refetch } = useQuery({
    queryKey: ["super-admin-rooms"],
    queryFn: () => fetchRooms(),
    enabled: !!user && isSuperAdmin,
  });

  const { data: profiles = [] } = useQuery({
    queryKey: ["super-admin-users"],
    queryFn: () => listUsersFn(),
    enabled: !!user && isSuperAdmin,
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [ownerUserId, setOwnerUserId] = useState<string>("self");
  const [genre, setGenre] = useState("Mystic Fantasy");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [ownerDrafts, setOwnerDrafts] = useState<Record<string, string>>({});
  const [assigningRoomId, setAssigningRoomId] = useState<string | null>(null);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !authorName.trim()) {
      toast.error("Please provide both a room title and author name.");
      return;
    }
    const finalSlug =
      slug.trim() ||
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    setSubmitting(true);

    try {
      const targetOwnerId = ownerUserId === "self" ? user?.id : ownerUserId;
      await createSanctuaryFn({
        data: {
          slug: finalSlug,
          title: title.trim(),
          authorName: authorName.trim(),
          genre: genre.trim() || "Mystic Fantasy",
          description: description.trim() || undefined,
          ownerUserId: targetOwnerId,
          status: "published",
        },
      });

      toast.success(`Sanctuary "${title}" created and owner assigned!`);
      setTitle("");
      setSlug("");
      setAuthorName("");
      setOwnerUserId("self");
      setDescription("");
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["super-admin-rooms"] });
      await refetch();
      navigate({ to: "/admin/vault", search: { room: finalSlug } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create sanctuary.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignOwner = async (roomId: string) => {
    const selected = ownerDrafts[roomId];
    const targetOwnerId = selected === "self" || !selected ? user?.id : selected;
    if (!targetOwnerId) return;

    const matchedProfile = profiles.find((p) => p.id === targetOwnerId);
    const nextAuthorName = matchedProfile?.display_name || matchedProfile?.username || undefined;

    setAssigningRoomId(roomId);
    try {
      await assignOwnerFn({
        data: {
          roomId,
          ownerUserId: targetOwnerId,
          authorName: nextAuthorName,
        },
      });
      toast.success("Sanctuary owner assigned! They can now configure Host Keys.");
      await queryClient.invalidateQueries({ queryKey: ["super-admin-rooms"] });
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not assign owner.");
    } finally {
      setAssigningRoomId(null);
    }
  };

  if (loading || !user) {
    return (
      <div className="container mx-auto px-4 py-20 text-center text-muted-foreground">
        Verifying Super Admin…
      </div>
    );
  }

  if (!isSuperAdmin) {
    return (
      <div className="container mx-auto max-w-md px-4 py-20 text-center">
        <ShieldCheck className="mx-auto mb-4 h-12 w-12 text-destructive" />
        <h1 className="font-display text-2xl font-bold">Access Restricted</h1>
        <p className="mt-2 text-muted-foreground">
          Only the platform Super Admin can access this hub.
        </p>
        <Button asChild className="mt-6" variant="outline">
          <Link to="/">Return to Platform</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-border/40 pb-6">
        <div>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="text-muted-foreground hover:text-foreground text-sm flex items-center gap-1"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Reader Platform
            </Link>
          </div>
          <h1 className="font-display text-3xl font-bold mt-2 text-glow flex items-center gap-3">
            <ShieldCheck className="h-8 w-8 text-primary" />
            Super Admin Governance Hub
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Create sanctuaries, assign sanctuary owners (including yourself), and manage the
            multiverse network.
          </p>
        </div>

        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button className="bg-gold-gradient text-gold-foreground font-semibold flex items-center gap-2">
              <Plus className="h-4 w-4" /> Spawn New Sanctuary
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-display text-xl">Spawn New Author Sanctuary</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreateRoom} className="space-y-4 pt-4">
              <div>
                <Label htmlFor="title">Sanctuary / Novel Title</Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Chronicles of the Moonlit Scriptorium"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="authorName">Display Author Name</Label>
                  <Input
                    id="authorName"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="e.g. Master Corvus"
                    required
                  />
                </div>

                <div>
                  <Label htmlFor="ownerSelect">Assign Sanctuary Owner</Label>
                  <Select value={ownerUserId} onValueChange={setOwnerUserId}>
                    <SelectTrigger id="ownerSelect">
                      <SelectValue placeholder="Choose owner" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="self">Myself (Super Admin)</SelectItem>
                      {profiles
                        .filter((p) => p.id !== user.id)
                        .map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.display_name || p.username} (@{p.username})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="slug">Custom URL Slug (optional)</Label>
                  <Input
                    id="slug"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="e.g. moonlit-scriptorium"
                  />
                </div>
                <div>
                  <Label htmlFor="genre">Genre</Label>
                  <Input
                    id="genre"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    placeholder="e.g. Dark Fantasy"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="desc">Synopsis & Lore Abstract</Label>
                <Textarea
                  id="desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief synopsis for seekers browsing the directory..."
                  rows={3}
                />
              </div>

              <DialogFooter className="pt-4">
                <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="bg-gold-gradient text-gold-foreground"
                >
                  {submitting ? "Spawning Sanctuary…" : "Confirm & Spawn Sanctuary"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 my-8">
        <div className="p-6 rounded-xl border border-border/60 bg-card/60 backdrop-blur-sm">
          <div className="text-muted-foreground text-sm font-medium">Total Author Sanctuaries</div>
          <div className="text-3xl font-display font-bold text-primary mt-2">{rooms.length}</div>
          <div className="text-xs text-muted-foreground mt-1">Isolated room instances running</div>
        </div>

        <div className="p-6 rounded-xl border border-border/60 bg-card/60 backdrop-blur-sm">
          <div className="text-muted-foreground text-sm font-medium">Super Admin Authority</div>
          <div className="text-3xl font-display font-bold text-foreground mt-2">Active</div>
          <div className="text-xs text-muted-foreground mt-1">Logged in as Platform Overseer</div>
        </div>

        <div className="p-6 rounded-xl border border-border/60 bg-card/60 backdrop-blur-sm">
          <div className="text-muted-foreground text-sm font-medium">Registered Users</div>
          <div className="text-3xl font-display font-bold text-foreground mt-2">
            {profiles.length}
          </div>
          <div className="text-xs text-muted-foreground mt-1">Eligible for Sanctuary Ownership</div>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="font-display text-xl font-semibold">Active Sanctuaries & Ownership</h2>
        <div className="grid grid-cols-1 gap-4">
          {rooms.map((room) => {
            const currentOwner = profiles.find((p) => p.id === room.author_id);
            const selectedOwner = ownerDrafts[room.slug] ?? room.author_id ?? "self";
            return (
              <div
                key={room.slug}
                className="p-5 rounded-xl border border-border/50 bg-card/40 flex flex-col gap-4 hover:border-primary/50 transition-colors"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-lg font-bold text-foreground">
                        {room.title}
                      </span>
                      <Badge variant="outline" className="text-xs border-primary/40 text-primary">
                        {room.genre || "Mystic"}
                      </Badge>
                      {room.is_featured && (
                        <Badge className="bg-gold-gradient text-gold-foreground text-xs">
                          Featured
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Author:{" "}
                      <span className="text-foreground font-medium">{room.author_name}</span> &bull;
                      Owner:{" "}
                      <span className="text-primary font-medium">
                        {room.author_id === user.id
                          ? "You (Super Admin)"
                          : currentOwner
                            ? `${currentOwner.display_name || currentOwner.username} (@${currentOwner.username})`
                            : room.author_id || "Unassigned"}
                      </span>{" "}
                      &bull; Slug:{" "}
                      <code className="text-xs bg-muted px-1.5 py-0.5 rounded">{room.slug}</code>
                    </p>
                    {room.description && (
                      <p className="text-xs text-muted-foreground max-w-2xl line-clamp-2">
                        {room.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link to="/sanctuary/$roomSlug" params={{ roomSlug: room.slug }}>
                        <ExternalLink className="h-4 w-4 mr-1.5" /> Enter Sanctuary
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link to="/admin/vault" search={{ room: room.slug }}>
                        <KeyRound className="h-4 w-4 mr-1.5 text-primary" /> Vault &amp; Keys
                      </Link>
                    </Button>
                    <Button
                      asChild
                      size="sm"
                      className="bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30"
                    >
                      <Link to="/sanctuary/$roomSlug/admin" params={{ roomSlug: room.slug }}>
                        <ShieldCheck className="h-4 w-4 mr-1.5" /> Scriptorium
                      </Link>
                    </Button>
                  </div>
                </div>

                <div className="pt-3 border-t border-border/30 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground flex items-center gap-1 mr-1">
                    <UserCheck className="h-3.5 w-3.5 text-primary" /> Assign Owner:
                  </span>
                  <Select
                    value={selectedOwner}
                    onValueChange={(val) =>
                      setOwnerDrafts((prev) => ({ ...prev, [room.slug]: val }))
                    }
                  >
                    <SelectTrigger className="w-[240px] h-8 text-xs">
                      <SelectValue placeholder="Select owner" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="self">Myself (Super Admin)</SelectItem>
                      {profiles
                        .filter((p) => p.id !== user.id)
                        .map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.display_name || p.username} (@{p.username})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs"
                    disabled={assigningRoomId === room.id}
                    onClick={() =>
                      void (room.id === "primary-room"
                        ? claimPrimaryFn()
                            .then(() => {
                              toast.success("Primary sanctuary registered under your name!");
                              return refetch();
                            })
                            .catch((err) =>
                              toast.error(
                                err instanceof Error ? err.message : "Could not register.",
                              ),
                            )
                        : handleAssignOwner(room.id))
                    }
                  >
                    {assigningRoomId === room.id
                      ? "Assigning…"
                      : room.slug === "the-boy-who-saw-the-truth" && room.author_id !== user.id
                        ? "Register Under My Name"
                        : "Save Owner"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
