import { Input } from "@/core/ui/input";
import { useDebounce } from "@uidotdev/usehooks";
import { Hash, X } from "lucide-react";
import { useState } from "react";
import { useGetEntityKindsQuery } from "../../api/graphql";
import { kindIcon } from "../entity/kindIcons";
import { type IconChoice, IconChoices } from "../entity/reagentIcons";
import { COUNT_RANGE, type CountChoice, countOf } from "./protocolForm";

export const COUNTS: IconChoice<CountChoice>[] = [
  { value: "one", label: "One", icon: Hash },
  { value: "some", label: "One or more", icon: Hash },
  { value: "any", label: "Any number", icon: Hash },
  { value: "custom", label: "Between…", icon: Hash },
];

export const Label = ({ children }: { children: string }) => <span className="text-xs font-medium text-muted-foreground">{children}</span>;

/** The kinds a role names, as chips; typing finds kinds by their symbol, Enter takes the word as typed. */
export const KindKeys = ({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) => {
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 250);
  const { data } = useGetEntityKindsQuery({ variables: { filters: { search }, pagination: { limit: 6 } }, skip: search.length < 2 });
  const add = (key: string) => {
    if (key && !value.includes(key)) onChange([...value, key]);
    setText("");
  };
  const found = text.trim().length >= 2 ? (data?.entityKinds ?? []).filter((kind) => !value.includes(kind.key)) : [];
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {value.map((key) => (
          <span key={key} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-xs">
            {key}
            <button type="button" aria-label={`Remove ${key}`} onClick={() => onChange(value.filter((other) => other !== key))}>
              <X className="size-3" />
            </button>
          </span>
        ))}
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            add(found[0]?.key ?? text.trim());
          }}
          placeholder={value.length ? "Add a kind…" : "Mouse, Slice…"}
          className="h-7 w-40 text-xs"
          aria-label="Add a kind"
        />
      </div>
      {found.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {found.map((kind) => {
            const Icon = kindIcon(kind);
            return (
              <button key={kind.id} type="button" className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2 py-0.5 text-xs hover:bg-muted" onClick={() => add(kind.key)}>
                <Icon className="size-3" /> {kind.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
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
