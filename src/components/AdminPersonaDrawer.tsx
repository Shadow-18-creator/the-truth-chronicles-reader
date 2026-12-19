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
import { Sparkles, Bot, Loader2, CheckCircle2, KeyRound, Copy, Scroll } from "lucide-react";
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
  const [geminiApiKey, setGeminiApiKey] = useState("");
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
    setResult(null);
    toast.info(`Loaded existing persona: ${char.character_name}`);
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
          gemini_api_key: geminiApiKey.trim() || undefined,
          roomSlug,
        },
      });

      setResult(res);
      void qc.invalidateQueries({ queryKey: ["available-characters"] });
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

          <div className="space-y-1.5 p-3 rounded-md border border-border/40 bg-muted/20">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-sans mb-1">
              <KeyRound className="h-3.5 w-3.5 text-primary" />
              <span>Optional Gemini API Key (Override)</span>
            </div>
            <Input
              type="password"
              placeholder="Leave blank to use Sanctuary Host Keys or Lovable AI Gateway"
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              className="bg-input/30 border-border/30 text-xs font-mono"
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
