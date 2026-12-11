import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/core/ui/command";
import { Input } from "@/core/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { useDebounce } from "@uidotdev/usehooks";
import { ChevronsUpDown, Hash, Tags } from "lucide-react";
import { useState } from "react";
import { reportError } from "@/core/notify";
import { KindCategory, useEnsureEntityKindMutation, useRoleMentionOptionsQuery } from "../../api/graphql";
import { CATEGORY_LABEL } from "../entity/categories";
import { CATEGORY_ICON } from "../knowledge/icons";
import { kindKeyOf } from "../entity/mentionTargets";
import { kindIcon } from "../entity/kindIcons";
import { type IconChoice, IconChoices } from "../entity/reagentIcons";
import { COUNT_RANGE, type CountChoice, type KindRef, countOf, kindRefOf } from "./protocolForm";

export const COUNTS: IconChoice<CountChoice>[] = [
  { value: "one", label: "One", icon: Hash },
  { value: "some", label: "One or more", icon: Hash },
  { value: "any", label: "Any number", icon: Hash },
  { value: "custom", label: "Between…", icon: Hash },
];

export const Label = ({ children }: { children: string }) => <span className="text-xs font-medium text-muted-foreground">{children}</span>;

/**
 * The kinds a role names, as chips, held by id; a click opens a search to
 * pick several (and kind tags: "any antibody"). A kind not there yet is made
 * from the search, of `category` or one picked there; a kind is never named by a typed key.
 */
export const KindPicker = ({
  value,
  onChange,
  tags,
  onTagsChange,
  category,
}: {
  value: KindRef[];
  onChange: (next: KindRef[]) => void;
  /** What a kind typed new is made as; none, each category is offered. */
  category?: KindCategory;
  /** Kind tags admitted besides the kinds ("any antibody"); offered only with `onTagsChange`. */
  tags?: string[];
  onTagsChange?: (next: string[]) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 200);
  const { data, loading } = useRoleMentionOptionsQuery({ variables: { search }, skip: !open });
  const [ensure, { loading: making }] = useEnsureEntityKindMutation({ refetchQueries: ["GetEntityKinds"] });
  const tagged = tags ?? [];
  const chosen = new Set(value.map((kind) => kind.id));
  const toggle = (kind: KindRef) => onChange(chosen.has(kind.id) ? value.filter((other) => other.id !== kind.id) : [...value, kindRefOf(kind)]);
  const toggleTag = (tag: string) => onTagsChange?.(tagged.includes(tag) ? tagged.filter((other) => other !== tag) : [...tagged, tag]);
  const make = async (label: string, as: KindCategory) => {
    try {
      const { data: made } = await ensure({ variables: { input: { key: kindKeyOf(label), label, category: as } } });
      if (made) onChange([...value, kindRefOf(made.ensureEntityKind)]);
      setText("");
    } catch (error) {
      reportError(error, "Couldn't make that kind");
    }
  };
  const kinds = data?.entityKinds ?? [];
  const tagsFound = onTagsChange ? (data?.kindTags ?? []).slice(0, 8) : [];
  const typed = text.trim();
  const isNew = typed.length >= 2 && !kinds.some((kind) => kind.label.toLowerCase() === typed.toLowerCase());
  const nothing = value.length === 0 && tagged.length === 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex min-h-8 w-full flex-wrap items-center gap-1.5 rounded-md border border-input px-2 py-1 text-left text-xs hover:bg-muted/40"
          aria-label="Pick kinds"
        >
          {tagged.map((tag) => (
            <span key={`tag:${tag}`} className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5">
              <Tags className="size-3" /> any {tag}
            </span>
          ))}
          {value.map((kind) => (
            <span key={kind.id} className="inline-flex items-center rounded-full border border-border bg-muted px-2 py-0.5">
              {kind.label}
            </span>
          ))}
          {nothing && <span className="text-muted-foreground">Any kind</span>}
          <ChevronsUpDown className="ml-auto size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <Command shouldFilter={false}>
          <CommandInput value={text} onValueChange={setText} placeholder={onTagsChange ? "Search kinds or tags…" : "Search kinds…"} />
          <CommandList>
            <CommandEmpty>{loading ? "Searching…" : "No kind found"}</CommandEmpty>
            {(value.length > 0 || tagged.length > 0) && !typed && (
              <CommandGroup heading="Picked">
                {tagged.map((tag) => (
                  <CommandItem key={`tag:${tag}`} value={`picked-tag:${tag}`} data-checked onSelect={() => toggleTag(tag)}>
                    <Tags /> any {tag}
                  </CommandItem>
                ))}
                {value.map((kind) => (
                  <CommandItem key={kind.id} value={`picked:${kind.id}`} data-checked onSelect={() => toggle(kind)}>
                    {kind.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {tagsFound.length > 0 && (
              <CommandGroup heading="Tags">
                {tagsFound.map(({ tag, kinds: count }) => (
                  <CommandItem key={tag} value={`tag:${tag}`} data-checked={tagged.includes(tag)} onSelect={() => toggleTag(tag)}>
                    <Tags /> any {tag}
                    <span className="text-muted-foreground">· {count}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {kinds.length > 0 && (
              <CommandGroup heading="Kinds">
                {kinds.map((kind) => {
                  const Icon = kindIcon(kind);
                  return (
                    <CommandItem key={kind.id} value={`kind:${kind.id}`} data-checked={chosen.has(kind.id)} onSelect={() => toggle(kind)}>
                      <Icon /> {kind.label}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
            {isNew && (
              <CommandGroup>
                {(category ? [category] : Object.values(KindCategory)).map((as) => {
                  const Icon = CATEGORY_ICON[as];
                  return (
                    <CommandItem key={as} value={`new:${as}`} disabled={making} onSelect={() => void make(typed, as)}>
                      <Icon /> New {CATEGORY_LABEL[as].toLowerCase()} “{typed}”
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

/** How many: three plain choices, and "between" for the rest. */
export const CountPills = ({ min, max, onChange }: { min: string; max: string; onChange: (range: { min: string; max: string }) => void }) => {
  const [custom, setCustom] = useState(countOf({ min, max }) === "custom");
  const count = custom ? "custom" : countOf({ min, max });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <IconChoices
        compact
        label="How many"
        options={COUNTS}
        value={count}
        onChange={(next) => {
          setCustom(next === "custom");
          if (next !== "custom") onChange(COUNT_RANGE[next]);
        }}
      />
      {count === "custom" && (
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Input className="h-7 w-14 text-xs" aria-label="At least" value={min} onChange={(event) => onChange({ min: event.target.value, max })} /> and
          <Input className="h-7 w-14 text-xs" aria-label="At most" placeholder="any" value={max} onChange={(event) => onChange({ min, max: event.target.value })} />
        </span>
      )}
    </div>
  );
};
