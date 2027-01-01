import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import {
  filterTranslationLanguages,
  getTranslationLanguage,
  TRANSLATION_LANGUAGES,
} from "@/lib/translation-catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type TranslationLanguagePickerProps = {
  id?: string;
  value: string;
  onValueChange: (code: string) => void;
  className?: string;
  compact?: boolean;
};

export function TranslationLanguagePicker({
  id,
  value,
  onValueChange,
  className,
  compact = false,
}: TranslationLanguagePickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => filterTranslationLanguages(query), [query]);
  const groups = useMemo(() => Array.from(new Set(filtered.map((l) => l.group))), [filtered]);

  const selectedLabel =
    value === "en"
      ? compact
        ? "English (Original)"
        : "English · Original"
      : (() => {
          const lang = getTranslationLanguage(value);
          if (!lang) return "Choose a language";
          return compact ? `${lang.name} (${lang.nativeName})` : `${lang.nativeName} · ${lang.name}`;
        })();

  const handleSelect = (code: string) => {
    onValueChange(code);
    setOpen(false);
    setQuery("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label="Choose chapter language"
          className={cn(
            "justify-between font-normal text-left",
            compact ? "h-8 w-full sm:w-[220px] text-xs" : "w-full",
            className,
          )}
        >
          <span className="truncate">{selectedLabel}</span>
          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[300px] sm:w-[320px] p-0">
        <div className="flex items-center gap-2 border-b border-border/50 px-3 py-2">
          <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${TRANSLATION_LANGUAGES.length} languages…`}
            aria-label="Search translation languages"
            className="h-7 border-0 bg-transparent p-0 text-xs shadow-none focus-visible:ring-0"
            autoFocus
          />
        </div>
        <div className="max-h-72 overflow-y-auto p-1">
          {(!query.trim() ||
            "english".includes(query.trim().toLowerCase()) ||
            "en".includes(query.trim().toLowerCase()) ||
            "original".includes(query.trim().toLowerCase())) && (
            <button
              type="button"
              onClick={() => handleSelect("en")}
              className={cn(
                "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent hover:text-accent-foreground",
                value === "en" && "bg-primary/10 text-primary font-medium",
              )}
            >
              <Check className={cn("h-3.5 w-3.5 shrink-0", value === "en" ? "opacity-100" : "opacity-0")} />
              <span>English · Original</span>
            </button>
          )}
          {groups.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              No matching languages found.
            </p>
          ) : (
            groups.map((group) => (
              <div key={group} className="pt-1.5">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group}
                </div>
                {filtered
                  .filter((l) => l.group === group)
                  .map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => handleSelect(lang.code)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent hover:text-accent-foreground",
                        value === lang.code && "bg-primary/10 text-primary font-medium",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Check
                          className={cn(
                            "h-3.5 w-3.5 shrink-0",
                            value === lang.code ? "opacity-100" : "opacity-0",
                          )}
                        />
                        <span className="truncate">
                          {lang.nativeName} · {lang.name}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        {lang.code}
                      </span>
                    </button>
                  ))}
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
