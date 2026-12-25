import { Button } from "@/core/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/core/ui/dropdown-menu";
import { FilterTrigger } from "@/core/ui/filter-bar";
import { Input } from "@/core/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/core/ui/toggle-group";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { cn } from "@/core/util/utils";
import { useDebounce } from "@uidotdev/usehooks";
import { Microscope, Plus, X } from "lucide-react";
import { useMemo } from "react";
import { decodeRecorded, encodeRecorded, isSound, READ, readFilter, recordedLabel, SOUGHT, STATED, soughtKind, type RecordedSought, type SoughtField, type SoughtRow } from "./recordedSought";

const ANY = "ANY";

/** What is asked of one part: a number with its unit, or one of a few names. */
const Field = ({ field, typed = "", onChange }: { field: SoughtField; typed?: string; onChange: (next: string) => void }) => (
  <label className="flex items-center gap-2 text-xs">
    <span className="w-24 shrink-0 text-muted-foreground">{field.word}</span>
    {field.options ? (
      <Select value={typed || ANY} onValueChange={(next) => onChange(next === ANY ? "" : next)}>
        <SelectTrigger size="sm" className="h-7 flex-1 text-xs" aria-label={field.word}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>anything</SelectItem>
          {field.options.map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : (
      <>
        <Input value={typed} onChange={(event) => onChange(event.target.value)} placeholder={field.eg} aria-invalid={!isSound(typed, field)} className="h-7 flex-1 text-xs" />
        <span className="w-14 shrink-0 text-muted-foreground">{field.units?.[0].replace("um", "µm").replace("**2", "²")}</span>
      </>
    )}
  </label>
);

const Row = ({ row, onChange, onDrop }: { row: SoughtRow; onChange: (next: SoughtRow) => void; onDrop: () => void }) => {
  const kind = soughtKind(row.kind);
  if (!kind) return null;
  const segment = "h-6 px-2 text-xs font-normal data-[state=on]:bg-primary/10 data-[state=on]:text-foreground";
  return (
    <div className="grid gap-1.5 rounded-md border border-border/60 p-2">
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium">{kind.label}</span>
        {row.kind !== READ && row.kind !== STATED && (
          <ToggleGroup type="single" size="sm" variant="outline" className="ml-auto" value={row.not ? "not" : "used"} onValueChange={(next) => next && onChange({ kind: row.kind, said: row.said, ...(next === "not" ? { not: true } : {}) })}>
            <ToggleGroupItem value="used" className={segment}>
              Used
            </ToggleGroupItem>
            <ToggleGroupItem value="not" className={segment}>
              Not used
            </ToggleGroupItem>
          </ToggleGroup>
        )}
        <Button variant="ghost" size="icon" className={cn("size-6", (row.kind === READ || row.kind === STATED) && "ml-auto")} aria-label={`Drop ${kind.label}`} onClick={onDrop}>
          <X className="size-3" />
        </Button>
      </div>
      {kind.fields.map((field) => (
        <Field key={field.key} field={field} typed={row.said[field.key]} onChange={(next) => onChange({ ...row, said: { ...row.said, [field.key]: next } })} />
      ))}
    </div>
  );
};

/**
 * How the data was recorded: a row per part, all of the same readout, so a laser of one
 * channel and an objective of another do not match together. Speaks {@link RecordedSought}.
 */
export const RecordedFilter = ({ value, onChange }: { value: RecordedSought; onChange: (next: RecordedSought) => void }) => {
  const once = new Set(value.filter(({ kind }) => kind === READ || kind === STATED).map(({ kind }) => kind));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <FilterTrigger active={value.length > 0} icon={Microscope} aria-label="Recorded with">
          <span className="max-w-64 truncate">{recordedLabel(value)}</span>
        </FilterTrigger>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid max-h-[70vh] w-96 gap-2 overflow-y-auto p-3">
        <p className="text-xs text-muted-foreground">
          {value.length > 0
            ? "All of this was so during the same readout. A number means about that much; > 5, < 5 and 5-10 work too."
            : "Which laser, objective or magnet, and how it was set. Data nobody said this of is not found."}
        </p>
        {value.map((row, at) => (
          // A row has no name of its own: two lasers are told apart by where they stand.
          <Row key={at} row={row} onChange={(next) => onChange(value.map((one, index) => (index === at ? next : one)))} onDrop={() => onChange(value.filter((_, index) => index !== at))} />
        ))}
        <div className="flex items-center justify-between">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 rounded-full text-xs font-normal">
                <Plus className="mr-1 size-3" /> Add
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
              {SOUGHT.filter(({ kind }) => !once.has(kind)).map(({ kind, label }) => (
                <DropdownMenuItem key={kind} onSelect={() => onChange([...value, { kind, said: {} }])}>
                  {label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {value.length > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground" onClick={() => onChange([])}>
              <X className="mr-1 size-3" /> Anything
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

/** The filter with its state in the URL: `read` for the server, settled so a keystroke does not refetch. */
export const useRecordedFilter = () => {
  const [text, setText] = useQueryState("recorded", parseAsString);
  const settled = useDebounce(text, 400);
  const value = useMemo(() => decodeRecorded(text), [text]);
  const read = useMemo(() => readFilter(decodeRecorded(settled)), [settled]);
  return {
    read,
    active: value.length > 0,
    clear: () => setText(null),
    pill: <RecordedFilter value={value} onChange={(next) => setText(next.length ? encodeRecorded(next) : null)} />,
  };
};
