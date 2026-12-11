import * as React from "react";
import { Link } from "react-router-dom";
import { Pencil } from "lucide-react";

import { HoverRow, HoverSectionLabel } from "@/core/ui/HoverShell";
import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { describeError } from "@/core/notify";
import { formatUnit } from "@/core/util/units";
import { cn } from "@/core/util/utils";
import { type ParameterFragment, ParameterType } from "../../api/graphql";
import { parameterTypeLabel } from "../../forms/entity/ParameterDeclarations";
import { parameterValues } from "../../forms/entity/parameterFields";
import { type SheetColumn, type SheetFilters, type SheetSortDirection, isScalarAttribute, withAttributeFilter } from "./kindSheet";

/**
 * Everything about one column of a kind's sheet, behind a click on its name, as the table
 * dataset page has it: what it is (its sort, unit, range, what it means), the values that
 * keep their rows, and sorting, hiding and editing it.
 */

export type KindColumnActions = {
  sort: SheetSortDirection | null;
  onSort: (direction: SheetSortDirection | null) => void;
  onHide?: () => void;
  filters: SheetFilters;
  onFilters: (next: SheetFilters) => void;
  /** Where the column is edited: the kind's schema page. */
  editLink?: string;
};

/** What a column that is not an attribute holds. */
const NOTES: Partial<Record<SheetColumn["kind"], string>> = {
  name: "What each one is called. Search the names in the bar above the table.",
  storedIn: "Where each one is kept now.",
  partOf: "What each one is part of: a slice of its mouse, a cell of its slice.",
  reference: "Each one's own tag: a label, a barcode, an id from elsewhere.",
  made: "When each one was made here.",
};

const rangeText = (spec: ParameterFragment) =>
  spec.min != null && spec.max != null ? `${spec.min} – ${spec.max}` : spec.min != null ? `≥ ${spec.min}` : spec.max != null ? `≤ ${spec.max}` : null;

/** A small pressed-or-not value, the table dataset page's distinct value. */
const ValueToggle = ({ on, onClick, title, children }: { on: boolean; onClick: () => void; title?: string; children: React.ReactNode }) => (
  <button
    type="button"
    aria-pressed={on}
    title={title}
    onClick={onClick}
    className={cn(
      "max-w-full truncate rounded px-1.5 py-px text-[11px] transition-colors",
      on ? "bg-primary/15 text-foreground ring-1 ring-primary/40" : "bg-muted/60 hover:bg-accent",
    )}
  >
    {children}
  </button>
);

/** One typed value, applied on Enter (or on leaving it); blank clears. A value of the wrong sort says why. */
const TypedFilter = ({
  initial,
  placeholder,
  onApply,
}: {
  initial: string;
  placeholder: string;
  /** Throws, in a sentence, when the typed value cannot be one. */
  onApply: (typed: string) => void;
}) => {
  const [typed, setTyped] = React.useState(initial);
  const [problem, setProblem] = React.useState<string | null>(null);
  const apply = () => {
    if (typed === initial) return;
    try {
      onApply(typed);
      setProblem(null);
    } catch (error) {
      setProblem(describeError(error).message);
    }
  };
  return (
    <div className="grid gap-1">
      <Input
        className="h-7 text-xs"
        placeholder={placeholder}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={apply}
        onKeyDown={(event) => {
          // The page binds keys of its own.
          event.stopPropagation();
          if (event.key === "Enter") apply();
        }}
        aria-label={placeholder}
      />
      {problem && <p className="text-[10px] text-destructive">{problem}</p>}
    </div>
  );
};

/** The values that keep their rows, as the column's sort allows: one held value (`has`), a tag that contains, stored or not. */
const ColumnFilter = ({ column, filters, onFilters }: { column: SheetColumn; filters: SheetFilters; onFilters: (next: SheetFilters) => void }) => {
  if (column.kind === "attribute" && column.spec && isScalarAttribute(column.spec)) {
    const spec = column.spec;
    const held = spec.key in filters.has ? filters.has[spec.key] : undefined;
    const keep = (value: unknown) => onFilters(withAttributeFilter(filters, spec.key, held === value ? undefined : value));
    if (spec.type === ParameterType.Choice || spec.type === ParameterType.Bool) {
      const options =
        spec.type === ParameterType.Bool
          ? [
              { value: true as unknown, label: "yes", description: undefined },
              { value: false as unknown, label: "no", description: undefined },
            ]
          : (spec.choices ?? []).map((choice) => ({ value: choice.value as unknown, label: choice.label?.trim() || choice.value, description: choice.description ?? undefined }));
      return (
        <>
          <div className="flex flex-wrap gap-1">
            {options.map((option) => (
              <ValueToggle key={String(option.value)} on={held === option.value} onClick={() => keep(option.value)} title={option.description}>
                {option.label}
              </ValueToggle>
            ))}
          </div>
          <p className="text-[10px] leading-snug text-muted-foreground">Click a value to keep only its rows; click it again to show all.</p>
        </>
      );
    }
    return (
      <TypedFilter
        // A new value from elsewhere (a chip cleared) starts the field again.
        key={String(held ?? "")}
        initial={held === undefined ? "" : String(held)}
        placeholder={spec.type === ParameterType.Date ? "Equals… 2026-12-11" : "Equals…"}
        onApply={(typed) => {
          const value = typed.trim() ? parameterValues([spec], [typed.trim()])[spec.key] : undefined;
          onFilters(withAttributeFilter(filters, spec.key, value));
        }}
      />
    );
  }
  if (column.kind === "reference")
    return (
      <TypedFilter
        key={filters.reference ?? ""}
        initial={filters.reference ?? ""}
        placeholder="Contains…"
        onApply={(typed) => onFilters({ ...filters, reference: typed.trim() || undefined })}
      />
    );
  if (column.kind === "storedIn") {
    const keep = (stored: boolean) => onFilters({ ...filters, stored: filters.stored === stored ? undefined : stored });
    return (
      <div className="flex flex-wrap gap-1">
        <ValueToggle on={filters.stored === true} onClick={() => keep(true)}>
          stored
        </ValueToggle>
        <ValueToggle on={filters.stored === false} onClick={() => keep(false)}>
          not put away
        </ValueToggle>
      </div>
    );
  }
  return null;
};

const filterable = (column: SheetColumn) =>
  (column.kind === "attribute" && !!column.spec && isScalarAttribute(column.spec)) || column.kind === "reference" || column.kind === "storedIn";

const ActionButton = ({ active, className, ...props }: React.ComponentProps<typeof Button> & { active?: boolean }) => (
  <Button variant={active ? "secondary" : "ghost"} size="sm" className={cn("h-6 px-2 text-xs", className)} {...props} />
);

export const KindColumnContent = ({ column, actions, onClose }: { column: SheetColumn; actions: KindColumnActions; onClose: () => void }) => {
  const spec = column.spec;
  // Close first, then act: hiding unmounts the header the popover hangs from.
  const run = (action: () => void) => {
    onClose();
    action();
  };
  const range = spec ? rangeText(spec) : null;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-col gap-0.5">
        <span className="min-w-0 break-words text-sm font-semibold leading-tight">{spec?.label?.trim() || column.label}</span>
        {spec && <span className="break-all font-mono text-[10px] text-muted-foreground">{spec.key}</span>}
      </div>

      {spec?.description?.trim() ? (
        <p className="text-xs text-muted-foreground">{spec.description}</p>
      ) : (
        NOTES[column.kind] && <p className="text-xs text-muted-foreground">{NOTES[column.kind]}</p>
      )}

      {spec && (
        <div className="flex flex-col gap-1">
          <HoverRow label="Sort of value" value={parameterTypeLabel(spec.type)} />
          {spec.unit && <HoverRow label="Unit" value={<span title={spec.unit}>{formatUnit(spec.unit) ?? spec.unit}</span>} />}
          {range && <HoverRow label="Range" value={<span className="tabular-nums">{range}</span>} />}
        </div>
      )}

      {filterable(column) && (
        <>
          <HoverSectionLabel>Keep only</HoverSectionLabel>
          <ColumnFilter column={column} filters={actions.filters} onFilters={actions.onFilters} />
        </>
      )}

      <div className="mt-1 flex flex-wrap items-center gap-1 border-t border-border/60 pt-1.5">
        {column.sortable && (
          <>
            <ActionButton active={actions.sort === "asc"} onClick={() => run(() => actions.onSort("asc"))}>
              Sort ascending
            </ActionButton>
            <ActionButton active={actions.sort === "desc"} onClick={() => run(() => actions.onSort("desc"))}>
              Sort descending
            </ActionButton>
            {actions.sort && <ActionButton onClick={() => run(() => actions.onSort(null))}>Clear sort</ActionButton>}
          </>
        )}
        <span className="ml-auto flex items-center gap-1">
          {spec && actions.editLink && (
            <ActionButton asChild>
              <Link to={actions.editLink} onClick={onClose}>
                <Pencil className="mr-1 h-3 w-3" /> Edit
              </Link>
            </ActionButton>
          )}
          {column.hideable && actions.onHide && <ActionButton onClick={() => run(actions.onHide!)}>Hide column</ActionButton>}
        </span>
      </div>
    </div>
  );
};

export const KindColumnPopover = ({ column, actions, children }: { column: SheetColumn; actions: KindColumnActions; children: React.ReactNode }) => {
  const [open, setOpen] = React.useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <KindColumnContent column={column} actions={actions} onClose={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
};
