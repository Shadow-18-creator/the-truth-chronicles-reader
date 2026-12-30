import { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Sparkles,
  Bot,
  Loader2,
  CheckCircle2,
  Copy,
  Scroll,
  Upload,
  WandSparkles,
  X,
} from "lucide-react";
import { CharacterAvatar } from "@/components/CharacterAvatar";
import { supabase } from "@/integrations/supabase/client";
import { streamImage } from "@/lib/stream-image";
import {
  saveCharacterPersona,
  type CompiledCharacter,
  type SavePersonaResult,
} from "@/lib/character.functions";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";

interface AdminPersonaDrawerProps {
  roomSlug?: string;
  existingCharacters?: CompiledCharacter[];
  trigger?: React.ReactNode;
  onPersonaCompiled?: (result: SavePersonaResult) => void;
}

const PRESET_TEMPLATES = [
  {
    label: "Darius (Protagonist)",
    id: "darius",
    name: "Darius — The Silent Seeker",
    personality:
      "Introspective, observant, speaks softly with heavy melancholy. Sees beyond physical veils. Unflinchingly loyal to truth, cautious with words.",
    context:
      "Stands inside the ruined archive of mirrors after discovering that his childhood journal contains glyphs he does not remember carving.",
  },
  {
    label: "Lucian (Sanctuary Guardian)",
    id: "lucian",
    name: "Lucian — Guardian of the First Veil",
    personality:
      "Ancient, austere, demanding. Speaks in resonant archaic prose. Values solemn vows, measures seekers by their resolve rather than their eloquence.",
    context:
      "Guarding the sealed corridor leading to the Scriptorium where unwritten prophecy scrolls rest.",
  },
  {
    label: "Elena (Rune Seer)",
    id: "elena",
    name: "Elena — The Weaver of Glyphs",
    personality:
      "Curious, agile-minded, warm yet enigmatic. Speaks with quick excitement when discussing arcane ciphers or astrological alignments.",
    context:
      "Deciphering margin annotations left by the previous archivist in the First Century chronicle.",
  },
];

export function AdminPersonaDrawer({
  roomSlug,
  existingCharacters = [],
  trigger,
  onPersonaCompiled,
}: AdminPersonaDrawerProps) {
  const [open, setOpen] = useState(false);
  const [characterId, setCharacterId] = useState("");
  const [characterName, setCharacterName] = useState("");
  const [rawPersonality, setRawPersonality] = useState("");
  const [eventContext, setEventContext] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarPrompt, setAvatarPrompt] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [generatingAvatar, setGeneratingAvatar] = useState(false);
  const [isCompiling, setIsCompiling] = useState(false);
  const [result, setResult] = useState<SavePersonaResult | null>(null);

  const qc = useQueryClient();
  const savePersonaFn = useServerFn(saveCharacterPersona);

  const applyTemplate = (tpl: (typeof PRESET_TEMPLATES)[0]) => {
    setCharacterId(tpl.id);
    setCharacterName(tpl.name);
    setRawPersonality(tpl.personality);
    setEventContext(tpl.context);
    toast.info(`Pre-filled template: ${tpl.label}`);
  };

  const loadExistingCharacter = (char: CompiledCharacter) => {
    setCharacterId(char.character_id);
    setCharacterName(char.character_name);
    setRawPersonality(char.raw_personality);
    setEventContext(char.event_context);
    setAvatarUrl(char.avatar_url ?? "");
    setResult(null);
    toast.info(`Loaded existing persona: ${char.character_name}`);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Please choose a PNG, JPG, or WebP 2D image.");
      return;
    }
    if (file.size > 1_500_000) {
      toast.error("Avatar image must be under 1.5 MB.");
      return;
    }

    setUploadingAvatar(true);
    try {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const slug = (characterId.trim() || "persona").toLowerCase().replace(/[^a-z0-9-]+/g, "-");
      const filePath = `personas/${roomSlug || "global"}/${slug}-${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from("avatars")
        .upload(filePath, file, { contentType: file.type, upsert: true });

      if (!uploadErr) {
        const { data: pub } = supabase.storage.from("avatars").getPublicUrl(filePath);
        if (pub?.publicUrl) {
          setAvatarUrl(pub.publicUrl);
          toast.success("2D character avatar uploaded.");
          return;
        }
      }

      // Clean inline fallback if storage bucket upload fails
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Could not read image file."));
        reader.readAsDataURL(file);
      });
      setAvatarUrl(dataUrl);
      toast.success("2D avatar attached.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not upload 2D avatar.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleGenerateAvatar = async () => {
    const base = avatarPrompt.trim() || `${characterName.trim()}, ${rawPersonality.trim()}`.trim();
    if (!base) {
      toast.error("Enter a character name or portrait description first.");
      return;
    }

    setGeneratingAvatar(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error("Sign in again to generate a character portrait.");
      await streamImage(
        "/api/profile/avatar",
        {
          prompt: `2D fantasy character portrait, crisp illustrated avatar; ${base}`,
          partial_images: 1,
        },
        (dataUrl) => setAvatarUrl(dataUrl),
        { Authorization: `Bearer ${token}` },
      );
      toast.success("2D character portrait generated!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate 2D portrait.");
    } finally {
      setGeneratingAvatar(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !characterId.trim() ||
      !characterName.trim() ||
      !rawPersonality.trim() ||
      !eventContext.trim()
    ) {
      toast.error("All required character fields must be filled.");
      return;
    }

    setIsCompiling(true);
    setResult(null);

    try {
      const res = await savePersonaFn({
        data: {
          character_id: characterId.trim(),
          character_name: characterName.trim(),
          raw_personality: rawPersonality.trim(),
          event_context: eventContext.trim(),
          roomSlug,
          avatar_url: avatarUrl.trim() || null,
        },
      });

      setResult(res);
      void qc.invalidateQueries({ queryKey: ["available-characters"] });
      void qc.invalidateQueries({ queryKey: ["manageable-characters"] });
      toast.success(`Persona for "${res.character_name}" compiled & deployed!`);
      if (onPersonaCompiled) onPersonaCompiled(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to compile persona.");
    } finally {
      setIsCompiling(false);
    }
  };

  const copyPrompt = () => {
    if (result?.compiled_system_prompt) {
      void navigator.clipboard.writeText(result.compiled_system_prompt);
      toast.success("Compiled system prompt copied to clipboard.");
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {trigger || (
          <Button variant="outline" className="border-primary/40 hover:bg-primary/10 text-primary">
            <Sparkles className="h-4 w-4 mr-2" />
            Train Character Persona
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader className="border-b border-border/40 pb-4 mb-6">
          <SheetTitle className="font-display text-2xl flex items-center gap-2">
            <Bot className="h-5 w-5 text-primary" />
            Character Persona Compiler
          </SheetTitle>
          <SheetDescription className="font-body italic">
            Distill raw character traits and active story context into a deployed AI persona for
            readers.
          </SheetDescription>
        </SheetHeader>

        <div className="mb-6 space-y-3">
          {existingCharacters.length > 0 && (
            <div>
              <p className="text-xs font-sans uppercase tracking-widest text-muted-foreground mb-2">
                Update Existing Character
              </p>
              <div className="flex flex-wrap gap-2">
                {existingCharacters.map((char) => (
                  <Button
                    key={char.character_id}
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => loadExistingCharacter(char)}
                    className="text-xs h-7"
                  >
                    {char.character_name}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="text-xs font-sans uppercase tracking-widest text-muted-foreground mb-2">
              Quick Templates
            </p>
            <div className="flex flex-wrap gap-2">
              {PRESET_TEMPLATES.map((tpl) => (
                <Button
                  key={tpl.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => applyTemplate(tpl)}
                  className="text-xs h-7"
                >
                  {tpl.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 2D Character Avatar (Upload, AI Generate, or URL) */}
          <div className="rounded-xl border border-border/50 bg-card/40 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <CharacterAvatar
                  name={characterName || characterId || "Character"}
                  avatarUrl={avatarUrl || null}
                  className="h-12 w-12"
                />
                <div className="min-w-0">
                  <Label className="text-xs font-sans uppercase tracking-widest">
                    2D Character Avatar
                  </Label>
                  <p className="text-[11px] text-muted-foreground truncate">
                    Shown beside this character&apos;s name &amp; chat replies.
                  </p>
                </div>
              </div>
              {avatarUrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setAvatarUrl("")}
                  className="h-7 px-2 text-xs text-muted-foreground"
                  aria-label="Remove character avatar"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <label className="inline-flex items-center justify-center gap-1.5 rounded-md border border-border/60 bg-background/40 hover:border-primary/50 px-3 py-1.5 text-xs font-sans cursor-pointer shrink-0">
                {uploadingAvatar ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5 text-primary" />
                )}
                Upload 2D Image
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleAvatarUpload(e)}
                  className="sr-only"
                  disabled={uploadingAvatar}
                />
              </label>

              <div className="flex flex-1 gap-2 min-w-0">
                <Input
                  placeholder="Optional portrait prompt for AI…"
                  value={avatarPrompt}
                  onChange={(e) => setAvatarPrompt(e.target.value)}
                  className="bg-input/40 border-border/40 text-xs h-8"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={generatingAvatar}
                  onClick={() => void handleGenerateAvatar()}
                  className="h-8 text-xs shrink-0"
                >
                  {generatingAvatar ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <>
                      <WandSparkles className="h-3.5 w-3.5 mr-1 text-primary" /> Create
                    </>
                  )}
                </Button>
              </div>
            </div>

            <Input
              placeholder="Or paste an image URL (https://…)"
              value={avatarUrl.startsWith("data:") ? "" : avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              className="bg-input/40 border-border/40 text-xs h-8"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="char-id" className="text-xs font-sans uppercase tracking-widest">
                Character ID Slug *
              </Label>
              <Input
                id="char-id"
                placeholder="e.g. darius"
                value={characterId}
                onChange={(e) => setCharacterId(e.target.value)}
                className="bg-input/40 border-border/40 text-sm font-mono"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="char-name" className="text-xs font-sans uppercase tracking-widest">
                Display Name *
              </Label>
              <Input
                id="char-name"
                placeholder="e.g. Darius — The Silent Seeker"
                value={characterName}
                onChange={(e) => setCharacterName(e.target.value)}
                className="bg-input/40 border-border/40 text-sm"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="raw-personality"
              className="text-xs font-sans uppercase tracking-widest"
            >
              Raw Personality & Mannerisms *
            </Label>
            <Textarea
              id="raw-personality"
              rows={4}
              placeholder="Describe traits, vocal habits, temperament, secrets, and moral compass..."
              value={rawPersonality}
              onChange={(e) => setRawPersonality(e.target.value)}
              className="bg-input/40 border-border/40 font-body text-sm"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="event-context" className="text-xs font-sans uppercase tracking-widest">
              Active Event Context *
            </Label>
            <Textarea
              id="event-context"
              rows={3}
              placeholder="Where is the character currently? What plot developments are top of mind?"
              value={eventContext}
              onChange={(e) => setEventContext(e.target.value)}
              className="bg-input/40 border-border/40 font-body text-sm"
              required
            />
          </div>

          <Button
            type="submit"
            disabled={isCompiling}
            className="w-full bg-gold-gradient text-gold-foreground font-semibold shadow-md py-5"
          >
            {isCompiling ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Compiling Persona…
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 mr-2" />
                Compile & Deploy Character Persona
              </>
            )}
          </Button>
        </form>

        {result && (
          <div className="mt-8 border border-primary/40 rounded-xl bg-card/70 p-5 shadow-arcane space-y-4">
            <div className="flex items-center justify-between border-b border-border/40 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                <h3 className="font-display text-lg text-glow">{result.character_name}</h3>
              </div>
              <Badge
                variant="outline"
                className="border-emerald-500/50 bg-emerald-500/10 text-emerald-400 font-sans text-xs"
              >
                ✦ {result.deployment_status || "Deployed"}
              </Badge>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5 text-xs font-sans uppercase tracking-widest text-primary">
                  <Scroll className="h-3.5 w-3.5" />
                  <span>Compiled System Prompt</span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={copyPrompt}
                  className="h-7 text-xs text-muted-foreground hover:text-foreground"
                >
                  <Copy className="h-3 w-3 mr-1" />
                  Copy
                </Button>
              </div>
              <pre className="p-3.5 rounded-lg bg-background/80 border border-border/40 text-xs font-mono text-muted-foreground max-h-48 overflow-y-auto whitespace-pre-wrap leading-relaxed">
                {result.compiled_system_prompt}
              </pre>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
