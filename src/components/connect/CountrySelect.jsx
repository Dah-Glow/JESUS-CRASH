import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { COUNTRIES } from "@/lib/countries";
import { cn } from "@/lib/utils";

export default function CountrySelect({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = COUNTRIES.find((country) => country.iso === value) ?? COUNTRIES[0];

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return COUNTRIES;
    return COUNTRIES.filter(
      (country) =>
        country.name.toLowerCase().includes(term) || country.dial.includes(term) || country.iso.toLowerCase() === term
    );
  }, [query]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="h-11 w-full justify-between border-input bg-background/60 px-3 font-normal"
        >
          <span className="flex items-center gap-2 truncate">
            <span className="text-lg leading-none">{selected.flag}</span>
            <span className="truncate text-sm">{selected.name}</span>
            <span className="text-xs text-muted-foreground">+{selected.dial}</span>
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[--radix-popover-trigger-width] p-0">
        <div className="flex items-center gap-2 border-b border-border/70 px-3 py-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search country or code"
            className="h-8 border-0 bg-transparent px-0 focus-visible:ring-0"
          />
        </div>
        <ScrollArea className="h-64">
          <div className="p-1">
            {filtered.length === 0 && (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">No country matches that search.</p>
            )}
            {filtered.map((country) => (
              <button
                key={country.iso}
                type="button"
                onClick={() => {
                  onChange(country.iso);
                  setOpen(false);
                  setQuery("");
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-secondary/70",
                  country.iso === selected.iso && "bg-grape/10 text-foreground"
                )}
              >
                <span className="text-lg leading-none">{country.flag}</span>
                <span className="flex-1 truncate">{country.name}</span>
                <span className="text-xs text-muted-foreground">+{country.dial}</span>
                {country.iso === selected.iso && <Check className="h-4 w-4 text-grape" />}
              </button>
            ))}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}