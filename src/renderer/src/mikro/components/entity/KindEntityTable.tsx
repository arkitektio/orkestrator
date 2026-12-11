import { useDialog } from "@/core/dialogs/registry";
import { MikroEntity } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/core/ui/dropdown-menu";
import { ErrorNote } from "@/core/ui/error-note";
import { FilterClear, FilterSearchField, FilterTrigger } from "@/core/ui/filter-bar";
import { Skeleton } from "@/core/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/core/ui/table";
import { useDebounce } from "@/core/util/hooks/use-debounce";
import { cn } from "@/core/util/utils";
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, ListFilter, Pencil, Plus, RotateCw, X } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { BehaviourType, type DetailEntityKindFragment, type GetKindEntitiesQuery, useGetKindEntitiesQuery } from "../../api/graphql";
import { hasEntityFields } from "../../forms/entity/EditEntityAttributesForm";
import { When } from "../knowledge/parts";
import { Place } from "../storage/EntityStorage";
import { AttributeCell } from "./AttributeCell";
import { hasBehaviour, markedColumn } from "./behaviours";
import { ExpiryHint } from "./Expiry";
import { KindColumnPopover } from "./KindColumnPopover";
import { KindTile } from "./kindIcons";
import {
  NO_FILTERS,
  SHEET_LIMIT,
  type SheetColumn,
  type SheetFilters,
  type SheetSort,
  type SheetSortDirection,
  columnFiltered,
  filterChips,
  filterOf,
  hasFilters,
  nextSort,
  orderOf,
  sheetColumns,
} from "./kindSheet";
import { kindSchemaLink } from "./links";

type Row = GetKindEntitiesQuery["entities"][number];

/** The columns a reader hid on this kind's sheet, kept on this device. */
const useHiddenColumns = (kind: string) => {
  const storageKey = `mikro:kind-sheet:hidden:${kind}`;
  const read = useCallback((): ReadonlySet<string> => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) ?? "[]") as unknown;
      return new Set(Array.isArray(stored) ? stored.map(String) : []);
    } catch {
      return new Set();
    }
  }, [storageKey]);
  const [hidden, setHidden] = useState(read);
  // Another kind's page reuses this table: read that kind's.
  useEffect(() => setHidden(read()), [read]);
  const update = (next: ReadonlySet<string>) => {
    setHidden(next);
    try {
      if (next.size) localStorage.setItem(storageKey, JSON.stringify([...next]));
      else localStorage.removeItem(storageKey);
    } catch {
      // A full or refused storage only forgets the choice.
    }
  };
  return [hidden, update] as const;
};

/**
 * A column's name, which opens its popover (what it is, keep only, sort, hide, edit), and a
 * sort arrow that shows itself on hover or while the column is sorted: the table dataset
 * page's header. Two sibling buttons: the popover's trigger is a button itself.
 */
const SheetHeader = ({
  column,
  direction,
  filtered,
  onSort,
  popover,
}: {
  column: SheetColumn;
  direction: SheetSortDirection | null;
  filtered: boolean;
  onSort: () => void;
  popover: (trigger: ReactNode) => ReactNode;
}) => (
  <div className={cn("flex items-center gap-0.5", column.kind === "name" ? "justify-start" : "justify-center")}>
    {popover(
      <button
        type="button"
        className={cn(
          "flex min-w-0 items-center gap-1 rounded px-1 py-0.5 font-semibold text-foreground/90 transition-colors hover:bg-accent",
          filtered && "bg-primary/10 text-foreground ring-1 ring-primary/40",
        )}
      >
        {filtered && <ListFilter className="h-3 w-3 shrink-0 text-primary" aria-label="filtered" />}
        <span className="max-w-48 truncate">{column.label}</span>
      </button>,
    )}
    {column.sortable && (
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Sort by ${column.label}`}
        onClick={onSort}
        // `opacity-0`, not `hidden`: the width stays, so the arrow showing does not move the column.
        className={cn(
          "h-6 w-6 shrink-0 transition-opacity",
          direction ? "text-primary opacity-100" : "opacity-0 focus-visible:opacity-100 group-hover/row:opacity-60",
        )}
      >
        {direction === "asc" ? <ArrowUp className="h-3.5 w-3.5" /> : direction === "desc" ? <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUpDown className="h-3.5 w-3.5" />}
      </Button>
    )}
  </div>
);

/**
 * A kind's entities as a sheet, like a table dataset's: one row each, one column per attribute
 * the kind declares. The server sorts and filters (search by name, a value a column holds, the
 * tag, stored or not): the sheet holds one page. A column's name opens what it is, what keeps
 * rows, sort, hide and edit; hidden columns are kept on this device. Double-click a value to
 * change it, right-click it for the values it held before; the pencil on a row sets all of
 * them at once. A value kept from a blind member shows as hidden. A query that fails says so
 * in place of the rows.
 */
export const KindEntityTable = ({
  kind,
  title,
  one = kind.label,
}: {
  kind: DetailEntityKindFragment;
  /** A heading, where the page has other sections to tell it from ("Lots and preps"); none on a kind's own page. */
  title?: string;
  /** What one row is called: "New lot". */
  one?: string;
}) => {
  const { openDialog } = useDialog();
  const [search, setSearch] = useState("");
  const needle = useDebounce(search, 250);
  const [sort, setSort] = useState<SheetSort>(null);
  const [filters, setFilters] = useState<SheetFilters>(NO_FILTERS);
  const [hidden, setHidden] = useHiddenColumns(kind.id);

  const ownDay = markedColumn(kind, BehaviourType.Expires);
  // Where each one is kept is its placement, not a column the kind declares: shown once the kind is stored.
  const stored = hasBehaviour(kind, BehaviourType.Storable);
  const columns = useMemo(() => sheetColumns(kind.attributes, stored), [kind.attributes, stored]);
  const shown = columns.filter((column) => !hidden.has(column.id));
  const hideable = columns.filter((column) => column.hideable);
  const editable = hasEntityFields(kind);

  const { data, previousData, loading, error, refetch } = useGetKindEntitiesQuery({
    variables: { filters: filterOf(kind.id, needle, filters), ordering: orderOf(sort, columns), pagination: { limit: SHEET_LIMIT } },
    notifyOnNetworkStatusChange: true,
  });
  // The rows stay while a new order or filter comes, so the sheet does not blink.
  const rows = (data ?? previousData)?.entities;
  const narrowed = !!needle.trim() || hasFilters(filters);
  const chips = filterChips(filters, kind.attributes);
  const span = shown.length + (editable ? 1 : 0);

  const cell = (column: SheetColumn, entity: Row): ReactNode => {
    switch (column.kind) {
      case "name":
        return (
          <MikroEntity.Smart object={entity}>
            <div className="flex items-center gap-2">
              <KindTile kind={entity.kind} size="sm" />
              <MikroEntity.DetailLink object={entity} className="font-medium hover:underline">
                {entity.name}
              </MikroEntity.DetailLink>
            </div>
          </MikroEntity.Smart>
        );
      case "attribute": {
        // The unit is in the header; the cell holds the number. The column each one's expiry is in says how far off it is.
        const spec = { ...column.spec!, unit: null };
        return column.spec!.key === ownDay ? (
          <span className="flex flex-col items-center leading-tight">
            <AttributeCell entity={entity} spec={spec} />
            <ExpiryHint on={entity.expiresOn} />
          </span>
        ) : (
          <AttributeCell entity={entity} spec={spec} />
        );
      }
      case "storedIn":
        return entity.placement ? <Place placement={entity.placement} /> : <span className="text-xs text-muted-foreground">Not put away</span>;
      case "partOf":
        return (
          entity.partOf && (
            <MikroEntity.DetailLink object={entity.partOf} className="hover:underline">
              {entity.partOf.name}
            </MikroEntity.DetailLink>
          )
        );
      case "reference":
        return entity.reference && <span className="font-mono text-xs">{entity.reference}</span>;
      case "made":
        return <When at={entity.createdAt} />;
    }
  };

  const body = (): ReactNode => {
    // The latest answer failed: say so, never the rows of an earlier search or filter as if they matched.
    if (error && !data)
      return (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={span} className="whitespace-normal p-3">
            <div className="flex items-start gap-2">
              <ErrorNote className="min-w-0 flex-1" error={error} title={`Couldn't load the ${title?.toLowerCase() ?? `${kind.label} rows`}`} />
              <Button variant="outline" size="sm" className="h-7 shrink-0 gap-1 text-xs" onClick={() => void refetch().catch(() => undefined)}>
                <RotateCw className="h-3 w-3" /> Retry
              </Button>
            </div>
          </TableCell>
        </TableRow>
      );
    if (!rows)
      return [0, 1, 2].map((index) => (
        <TableRow key={index} className="hover:bg-transparent">
          {Array.from({ length: span }, (_, column) => (
            <TableCell key={column} className="py-2">
              <Skeleton className="mx-auto h-3 w-16" />
            </TableCell>
          ))}
        </TableRow>
      ));
    if (rows.length === 0)
      return (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={span} className="h-20 text-center text-sm text-muted-foreground">
            {narrowed ? "Nothing matches." : one === kind.label ? `No ${kind.label} yet.` : `No ${one} of ${kind.label} yet.`}
          </TableCell>
        </TableRow>
      );
    return rows.map((entity) => (
      <TableRow key={entity.id} className="group/row border-border/60">
        {shown.map((column) => (
          <TableCell
            key={column.id}
            // A cell's `X.Smart` is an `@container`, which gives it no min-content width: the content sizes the column.
            className={cn("px-2 py-1.5 align-middle *:[container-type:normal]!", column.kind === "name" ? "pl-3" : "text-center")}
          >
            {cell(column, entity)}
          </TableCell>
        ))}
        {editable && (
          <TableCell className="w-10 px-2 py-1.5">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 opacity-0 transition-opacity focus-visible:opacity-100 group-hover/row:opacity-100"
              aria-label={`Set what ${entity.name} records`}
              onClick={() =>
                openDialog("editentityattributes", { entity: { ...entity, kind: { attributes: kind.attributes, behaviours: kind.behaviours } } }, { size: "medium" })
              }
            >
              <Pencil className="h-3 w-3" />
            </Button>
          </TableCell>
        )}
      </TableRow>
    ));
  };

  return (
    // No card of its own: the pills and the sheet sit on the page, as on a table dataset's.
    <section className="flex min-w-0 flex-col">
      {title && <h2 className="mb-2 px-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>}
      {/* The table dataset page's row of pills: what narrows is tinted, Clear shows once something does. */}
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <FilterSearchField value={search} onChange={setSearch} placeholder="Search names…" />
        {hideable.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <FilterTrigger active={hidden.size > 0} icon={Columns3} aria-label="Columns">
                {hidden.size > 0 ? `${columns.length - hidden.size} of ${columns.length} columns` : "All columns"}
              </FilterTrigger>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
              {hideable.map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  className="text-xs"
                  checked={!hidden.has(column.id)}
                  // Keep the menu open: hiding several columns is one errand.
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={(visible) => {
                    const next = new Set(hidden);
                    if (visible) next.delete(column.id);
                    else next.add(column.id);
                    setHidden(next);
                  }}
                >
                  {column.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {chips.map((chip) => (
          <span key={chip.id} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 pl-2.5 pr-1 text-xs text-foreground">
            <ListFilter className="h-3.5 w-3.5 text-primary" />
            <span className="max-w-56 truncate">{chip.text}</span>
            <button
              type="button"
              aria-label={`Stop keeping only ${chip.text}`}
              className="rounded-full p-0.5 text-muted-foreground hover:bg-primary/15 hover:text-foreground"
              onClick={() => setFilters(chip.clear(filters))}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {(search || hasFilters(filters) || hidden.size > 0 || sort) && (
          <FilterClear
            onClear={() => {
              setSearch("");
              setFilters(NO_FILTERS);
              setSort(null);
              setHidden(new Set());
            }}
          />
        )}
        <Button
          variant="outline"
          size="sm"
          className="ml-auto h-8 gap-1.5 rounded-full font-normal"
          onClick={() => openDialog("createmikroentity", { kind: kind.id }, { size: "medium" })}
        >
          <Plus className="h-3.5 w-3.5" /> New {one}
        </Button>
      </div>

      <div className="relative max-h-[70vh] overflow-auto rounded-lg border">
        {/* While a new order or filter runs, the old rows stay; the sweep says it is working. */}
        {loading && rows && !error && (
          <div className="pointer-events-none sticky top-9 z-30 -mb-0.5 h-0.5 overflow-hidden">
            <div className="h-full w-1/3 animate-task-sweep rounded-full bg-primary/70" />
          </div>
        )}
        <Table className="text-sm" containerClassName="overflow-visible">
          <TableHeader className="sticky top-0 z-20 bg-muted/90 backdrop-blur-sm [&_tr]:border-b">
            <TableRow className="group/row hover:bg-transparent">
              {shown.map((column) => {
                const direction = sort?.column === column.id ? sort.direction : null;
                return (
                  <TableHead
                    key={column.id}
                    className={cn("h-9 px-2 text-xs text-muted-foreground", column.kind === "name" && "pl-2")}
                    aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : undefined}
                  >
                    <SheetHeader
                      column={column}
                      direction={direction}
                      filtered={columnFiltered(column, filters)}
                      onSort={() => setSort(nextSort(sort, column.id))}
                      popover={(trigger) => (
                        <KindColumnPopover
                          column={column}
                          actions={{
                            sort: direction,
                            onSort: (next) => setSort(next ? { column: column.id, direction: next } : null),
                            onHide: column.hideable ? () => setHidden(new Set([...hidden, column.id])) : undefined,
                            filters,
                            onFilters: setFilters,
                            editLink: kindSchemaLink(kind.id),
                          }}
                        >
                          {trigger}
                        </KindColumnPopover>
                      )}
                    />
                  </TableHead>
                );
              })}
              {editable && <TableHead className="h-9 w-10" />}
            </TableRow>
          </TableHeader>
          <TableBody>{body()}</TableBody>
        </Table>
      </div>

      <div className="flex items-center gap-2 pt-2 text-xs text-muted-foreground">
        {rows && !(error && !data) && (
          <span className="tabular-nums">
            {rows.length === SHEET_LIMIT
              ? `The first ${SHEET_LIMIT}: search or keep only some to see the rest.`
              : `${rows.length} ${rows.length === 1 ? "row" : "rows"}${narrowed ? " match" : ""}`}
          </span>
        )}
      </div>
    </section>
  );
};
