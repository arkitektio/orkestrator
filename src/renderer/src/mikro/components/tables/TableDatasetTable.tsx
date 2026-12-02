"use client";

import {
  type ColumnDef,
  type ColumnSizingState,
  type SortingState,
  type VisibilityState,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpDown,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  Copy,
  Equal,
  EqualApproximately,
  EqualNot,
  FilterX,
  ListFilter,
  SquareCheck,
  Tags,
  X,
} from "lucide-react";
import * as React from "react";

import { Button } from "@/core/ui/button";
import { Checkbox } from "@/core/ui/checkbox";
import { Skeleton } from "@/core/ui/skeleton";
import { FilterClear, FilterSearchField, FilterTrigger } from "@/core/ui/filter-bar";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/core/ui/context-menu";
import { reportErrorAs, toast } from "@/core/notify";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/core/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/core/ui/table";
import {
  type TableDatasetFragment,
  useGetTableDatasetAnchorsQuery,
} from "@/mikro/api/graphql";
import { cn } from "@/core/util/utils";
import { MikroMeshObject } from "@/core/linkers";

import {
  ColumnAxisGlyph,
  ColumnInfoPopover,
  type SortDirection,
} from "./ColumnInfoPopover";
import {
  MIN_COLUMN_WIDTH,
  mergeMeasuredWidths,
  unsizedColumns,
} from "./columnSizing";
import { TableAnchorsOverlay, type ThinTableAnchor } from "./TableAnchorsOverlay";
import {
  type RowPinningAnchor,
  anchorLabelsForRow,
  partitionTableAnchors,
  rowPinningAnchors,
} from "./tableAnchors";
import {
  type RowRange,
  type RowWindow,
  type TableBlockStore,
  type TableRowEntry,
  type ValueStore,
  createValueStore,
  rowWindow,
  sameRowRange,
  sameRowWindow,
} from "./tableBlocks";
import {
  rowsToCsv,
  useDuckDbTable,
} from "./useDuckDbTable";
import {
  cellFilterActions,
  clearFilter,
  describeFilter,
  hasActiveFilters,
  setFilter,
  type TableColumnFilter,
  type TableColumnFilters,
} from "./tableFilters";
import { formatUnit } from "@/core/util/units";

export type Item = Record<string, unknown>;

type TableColumn = TableDatasetFragment["columns"][number];

const formatCellValue = (value: unknown) => {
  if (value == null) {
    return "";
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
};

// Rows arrive one DuckDB block at a time and carry no server-side identity, so
// a selection has to be keyed by the values themselves. A positional key would
// make a row picked near the top come back selected wherever that slot is
// after a re-sort. Rows that are byte-identical do share a key and therefore
// toggle together — which is the only honest answer for rows nothing can tell
// apart. Computed once per row, when its block lands (`TableBlockStore.put`).
export const resolveRowKey = (row: Item, columnNames: string[]) => {
  if (typeof row.id === "string") {
    return row.id;
  }

  return columnNames
    .map((columnName) => JSON.stringify(row[columnName] ?? null))
    .join("\u0001");
};

/**
 * Tick or untick one row. The selection keeps the row's RECORD, not just its
 * key: a row ticked near the top has long been evicted from the block cache
 * by the time the reader exports from row 80,000, and there is no id to
 * re-query it by. Keeping the record makes a selection export a client-side
 * write with no second trip to DuckDB.
 */
export const toggleRowSelection = (
  current: Record<string, Item>,
  row: { key: string; record: Item },
  selected = !(row.key in current),
): Record<string, Item> => {
  if (selected === row.key in current) return current;
  if (selected) return { ...current, [row.key]: row.record };
  const next = { ...current };
  delete next[row.key];
  return next;
};

/**
 * Every row is this tall, exactly: the grid places rows by arithmetic
 * (index × height) instead of measuring them, which is what keeps scrolling
 * a million-row sheet as cheap as scrolling a short one. Cells are one line
 * (values truncate), so nothing in a row can make it taller.
 */
const ROW_HEIGHT = 33;

/** Rows drawn above and below the screen, so a flick does not show holes. */
const OVERSCAN_ROWS = 12;

/**
 * Chromium will not lay out an element taller than ~33.5M px, so the sheet
 * holds at most this many rows; a bigger result shows its first million and
 * says so. Search, filter or sort to reach the rest.
 */
const MAX_SHEET_ROWS = Math.floor(33_000_000 / ROW_HEIGHT);

/** How long the scroll must rest before the anchors in view are recomputed. */
const SETTLE_MS = 150;

// A table of numbers is here to be read, so the checkboxes stay out of the way
// until the pointer (or the keyboard) asks for them: hidden by default, faded
// in on the row under the cursor, and held visible for as long as the box is
// ticked. The column keeps its width either way, so revealing one does not
// shift the numbers sideways mid-read.
const SELECT_REVEAL_CLASSES =
  "border-border bg-background opacity-0 ring-0 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100";

/** A button in the filter row, shaped like its pills (`core/ui/filter-bar`). */
const PILL_BUTTON = "h-8 gap-1.5 rounded-full font-normal";

// The checkbox and row-number columns are the sheet's gutter, not data: a
// faint fill and a rule on the right set them apart from the first column,
// as a spreadsheet's row headers are.
const GUTTER_COLUMNS = new Set(["select", "index"]);
const GUTTER_CLASSES = "bg-muted/40 group-hover/row:bg-muted/60";
const gutterClasses = (columnId: string) =>
  GUTTER_COLUMNS.has(columnId) ? cn(GUTTER_CLASSES, columnId === "index" && "border-r") : undefined;

/** One line of cell: the padding that, with the text's line, makes `ROW_HEIGHT`. */
const ROW_CELL_CLASSES = "py-1.5";

// One quiet line per column: the name, which opens the column's popover, and
// a sort control that only shows itself when the row is hovered or the column
// is sorted. Everything the header used to spell out under the name — role
// badge, dtype, unit — is in the popover now, so a wide table reads as its
// numbers rather than as a row of badges. Two sibling buttons, not one: the
// popover trigger is itself a button, and a button inside a button is
// invalid HTML that Radix also warns about.
const ColumnHeader = (props: {
  column: TableColumn;
  store: TableDatasetFragment["store"];
  sortDirection: SortDirection;
  onSort: (direction: SortDirection) => void;
  onHide: () => void;
  filter?: TableColumnFilter;
  onFilter: (filter: TableColumnFilter | null) => void;
}) => {
  const { column, store, sortDirection, onSort, onHide, filter, onFilter } = props;

  // Cycle asc → desc → none so the one arrow drives all three states.
  const toggleSort = () =>
    onSort(
      sortDirection === "asc" ? "desc" : sortDirection === "desc" ? false : "asc",
    );

  return (
    // Centred over the column, because the values under it are: a header
    // hugging the left edge of a wide column stops reading as the label of
    // the numbers below it. The sort control trails the name rather than
    // being pinned to the cell's edge, so the fitting pass measures it and
    // it can never land on top of a long name.
    <div className="flex items-center justify-center gap-0.5">
      <ColumnInfoPopover
        column={column}
        store={store}
        actions={{ sortDirection, onSort, onHide, filter, onFilter }}
      >
        <button
          type="button"
          title={`${column.dtype}${formatUnit(column.unit as string | null) ? ` · ${formatUnit(column.unit as string | null)}` : ""}`}
          className={cn(
            "flex min-w-0 items-center gap-1 rounded px-1 py-0.5 text-center font-semibold text-foreground/90 transition-colors hover:bg-accent",
            // A filtered column says so where it is named, like the filter row's pills.
            filter && "bg-primary/10 text-foreground ring-1 ring-primary/40",
          )}
        >
          <ColumnAxisGlyph column={column} />
          {filter && <ListFilter className="h-3 w-3 shrink-0 text-primary" aria-label="filtered" />}
          <span className="max-w-40 truncate">
            {column.longName ?? column.name}
          </span>
        </button>
      </ColumnInfoPopover>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Sort by ${column.name}`}
        onClick={toggleSort}
        // `opacity-0`, not `hidden`: the width stays reserved so revealing
        // the arrow on hover does not shift the column sideways.
        className={cn(
          "h-6 w-6 shrink-0 transition-opacity",
          sortDirection
            ? "text-primary opacity-100"
            : "opacity-0 group-hover/row:opacity-60 focus-visible:opacity-100",
        )}
      >
        {sortDirection === "asc" ? (
          <ArrowUp className="h-3.5 w-3.5" />
        ) : sortDirection === "desc" ? (
          <ArrowDown className="h-3.5 w-3.5" />
        ) : (
          <ArrowUpDown className="h-3.5 w-3.5" />
        )}
      </Button>
    </div>
  );
};

const CELL_ACTION_ICON = {
  same: Equal,
  similar: EqualApproximately,
  atLeast: ChevronsRight,
  atMost: ChevronsLeft,
  exclude: EqualNot,
} as const;

/**
 * What a right-click on a cell offers: keep rows like it (the same value, a
 * similar one, at least or at most it), drop rows like it, copy it, or tick
 * its row. The filters land in the filter row as chips.
 */
const CellMenu = ({
  cell,
  label,
  current,
  onFilter,
  onClearFilter,
  selected,
  onToggleRow,
}: {
  cell: { column: string; value: unknown };
  label: string;
  current: TableColumnFilter | undefined;
  onFilter: (filter: TableColumnFilter) => void;
  onClearFilter: () => void;
  selected: boolean;
  onToggleRow: () => void;
}) => {
  const actions = cellFilterActions(cell.column, cell.value, current, label);
  const text = formatCellValue(cell.value);
  return (
    <ContextMenuContent className="w-64">
      <ContextMenuLabel className="flex min-w-0 items-baseline gap-1.5 text-xs font-normal">
        <span className="shrink-0 text-muted-foreground">{label}</span>
        <span className="min-w-0 truncate font-mono">{text === "" ? "empty" : text}</span>
      </ContextMenuLabel>
      <ContextMenuSeparator />
      {actions.map((action) => {
        const Icon = CELL_ACTION_ICON[action.key];
        return (
          <ContextMenuItem key={action.key} onSelect={() => onFilter(action.filter)}>
            <Icon className="h-4 w-4" />
            <span className="min-w-0 truncate">{action.label}</span>
          </ContextMenuItem>
        );
      })}
      {current && (
        <ContextMenuItem onSelect={onClearFilter}>
          <FilterX className="h-4 w-4" />
          <span className="min-w-0 truncate">Clear the {label} filter</span>
        </ContextMenuItem>
      )}
      <ContextMenuSeparator />
      <ContextMenuItem
        onSelect={() => {
          void navigator.clipboard
            .writeText(text)
            .then(() => toast.success("Copied the value"))
            .catch(reportErrorAs("Couldn't copy the value"));
        }}
      >
        <Copy className="h-4 w-4" />
        Copy value
      </ContextMenuItem>
      <ContextMenuItem onSelect={onToggleRow}>
        <SquareCheck className="h-4 w-4" />
        {selected ? "Unselect row" : "Select row"}
      </ContextMenuItem>
    </ContextMenuContent>
  );
};

/** How many skeleton rows the first load shows: about a screenful. */
const SKELETON_ROWS = 14;

/** Bar widths a skeleton cell cycles through, so the rows read as values, not stripes. */
const SKELETON_WIDTHS = ["w-10", "w-16", "w-12", "w-20", "w-14"] as const;

const skeletonWidth = (rowIndex: number, columnIndex: number) =>
  SKELETON_WIDTHS[(rowIndex * 3 + columnIndex * 7) % SKELETON_WIDTHS.length];

/**
 * The first block, before it arrives: one row per row to come, laid out like
 * the real ones (the gutter's number on the right, values centred) and fading
 * towards the bottom. Bars are narrow and fixed so they never set a column's
 * width; the columns are fitted once the real rows are in.
 */
const SkeletonRows = ({ columnIds, count }: { columnIds: string[]; count: number }) => (
  <>
    {Array.from({ length: count }, (_, rowIndex) => (
      <TableRow
        key={rowIndex}
        aria-hidden
        className="hover:bg-transparent"
        style={{ height: ROW_HEIGHT, opacity: 1 - (rowIndex / count) * 0.7 }}
      >
        {columnIds.map((columnId, columnIndex) => (
          <TableCell key={columnId} className={cn(ROW_CELL_CLASSES, gutterClasses(columnId))}>
            {columnId === "select" ? null : columnId === "index" ? (
              <Skeleton className="ml-auto h-3 w-5" />
            ) : (
              <Skeleton className={cn("mx-auto h-3", skeletonWidth(rowIndex, columnIndex))} />
            )}
          </TableCell>
        ))}
      </TableRow>
    ))}
  </>
);

const EMPTY_ANCHORS: readonly ThinTableAnchor[] = [];
const EMPTY_LABELS: readonly string[] = [];
const EMPTY_ROWS: Item[] = [];

/**
 * The header row's column definitions. Only the header: the body is drawn by
 * `VirtualRows` straight from the block cache, not through react-table's row
 * model, so scrolling builds no row objects at all.
 */
const calculateColumns = (
  columns: TableColumn[],
  options: {
    store: TableDatasetFragment["store"];
    sorting: SortingState;
    onColumnSortingChange: (
      columnName: string,
      direction: SortDirection,
    ) => void;
    onHideColumn: (columnName: string) => void;
    columnFilters: TableColumnFilters;
    onColumnFilterChange: (columnName: string, filter: TableColumnFilter | null) => void;
  },
): ColumnDef<Item>[] => {
  const calculatedColumns: ColumnDef<Item>[] = [
    {
      id: "select",
      // No "select all": there is no page to select, and ticking every row
      // of a result nobody has seen is what "Export as CSV" is for.
      header: () => <span className="sr-only">Selected</span>,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
    },
    {
      id: "index",
      header: () => <div className="pr-3 text-right font-medium">#</div>,
      enableSorting: false,
      enableHiding: false,
    },
  ];

  [...columns]
    .sort((a, b) => a.order - b.order)
    .forEach((column) => {
      const activeSort = options.sorting.find(
        (entry) => entry.id === column.name,
      );
      const sortDirection = activeSort
        ? activeSort.desc
          ? "desc"
          : "asc"
        : false;

      calculatedColumns.push({
        id: column.name,
        accessorKey: column.name,
        header: () => (
          <ColumnHeader
            column={column}
            store={options.store}
            sortDirection={sortDirection}
            onSort={(direction) =>
              options.onColumnSortingChange(column.name, direction)
            }
            onHide={() => options.onHideColumn(column.name)}
            filter={options.columnFilters[column.name]}
            onFilter={(filter) => options.onColumnFilterChange(column.name, filter)}
          />
        ),
      });
    });

  return calculatedColumns;
};

type CellRenderer = (columnId: string, record: Item) => React.ReactNode;

const createCellRenderer =
  (meshLinks?: ReadonlyMap<string, string>): CellRenderer =>
  (columnId, record) => {
    const text = formatCellValue(record[columnId]);
    // An id column a mesh collection keys: each value is a mesh, and the
    // mesh has a page.
    const collectionId = meshLinks?.get(columnId);
    if (collectionId && text !== "") {
      return (
        <div className="truncate text-center font-mono text-sm">
          <MikroMeshObject.DetailLink
            object={{ id: `${collectionId}:${text}` }}
            className="text-primary hover:underline"
            title={`Open mesh ${text}`}
          >
            {text}
          </MikroMeshObject.DetailLink>
        </div>
      );
    }
    // Widths are fixed after the first fit, so a longer value further down
    // clips rather than widening the column under the reader; the whole
    // value stays one hover away.
    return (
      <div className="truncate text-center font-mono text-sm" title={text}>
        {text}
      </div>
    );
  };

// The row number, plus a marker when a coordinate anchor pins this row —
// the table's twin of the viewport overlay's in-view rule, at row grain, so
// the anchored slices are findable while scrolling. The glyph's slot is always
// reserved: rows with no marker must lay out exactly like rows with one.
const IndexCell = ({ index, labels }: { index: number; labels: readonly string[] }) => (
  <div className="flex items-center justify-end gap-0.5 text-xs tabular-nums text-muted-foreground">
    <span>{index + 1}</span>
    <span
      className="inline-flex h-2.5 w-2.5 shrink-0 items-center"
      title={labels.length ? labels.join(", ") : undefined}
      aria-hidden={labels.length === 0}
    >
      {labels.length > 0 && <Tags className="h-2.5 w-2.5 text-muted-foreground/70" />}
    </span>
  </div>
);

/**
 * One row of the sheet. Memoized on its entry: scrolling mounts the rows that
 * come into view and leaves the others alone, and a block landing re-renders
 * only the rows that were placeholders.
 */
const VirtualRow = React.memo(function VirtualRow({
  index,
  entry,
  columnIds,
  renderCell,
  selected,
  menuColumn,
  pinned,
  onToggle,
}: {
  index: number;
  entry: TableRowEntry | undefined;
  columnIds: string[];
  renderCell: CellRenderer;
  selected: boolean;
  menuColumn: string | null;
  pinned: readonly RowPinningAnchor[];
  onToggle: (entry: TableRowEntry, selected: boolean) => void;
}) {
  if (!entry) {
    // Not loaded yet (a fast drag outran its block): a placeholder of the
    // same height, numbered, so the reader sees where they are.
    return (
      <tr aria-hidden className="border-b" style={{ height: ROW_HEIGHT }}>
        {columnIds.map((columnId, columnIndex) => (
          <TableCell key={columnId} className={cn(ROW_CELL_CLASSES, gutterClasses(columnId))}>
            {columnId === "select" ? null : columnId === "index" ? (
              <div className="pr-3 text-right text-xs tabular-nums text-muted-foreground/60">
                {index + 1}
              </div>
            ) : (
              <Skeleton className={cn("mx-auto h-3", skeletonWidth(index, columnIndex))} />
            )}
          </TableCell>
        ))}
      </tr>
    );
  }

  const labels = pinned.length ? anchorLabelsForRow(pinned, entry.record) : EMPTY_LABELS;

  return (
    <TableRow
      className="group/row"
      style={{ height: ROW_HEIGHT }}
      data-state={selected ? "selected" : undefined}
    >
      {columnIds.map((columnId) => (
        <TableCell
          key={columnId}
          data-column-id={columnId}
          data-row-key={entry.key}
          className={cn(
            ROW_CELL_CLASSES,
            gutterClasses(columnId),
            menuColumn === columnId && "bg-primary/10",
          )}
        >
          {columnId === "select" ? (
            <Checkbox
              checked={selected}
              onCheckedChange={(value) => onToggle(entry, !!value)}
              aria-label="Select row"
              className={cn(SELECT_REVEAL_CLASSES, selected && "opacity-100")}
            />
          ) : columnId === "index" ? (
            <IndexCell index={entry.index} labels={labels} />
          ) : (
            renderCell(columnId, entry.record)
          )}
        </TableCell>
      ))}
    </TableRow>
  );
});

const INITIAL_WINDOW: RowWindow = { start: 0, end: 0, visibleStart: 0, visibleEnd: 0 };

/**
 * The rows a scroll box shows, recomputed on scroll and resize. Only a
 * change of window re-renders (every `ROW_HEIGHT` px of scroll, not every
 * pixel), and only the component that holds it.
 */
const useRowWindow = (
  scrollRef: React.RefObject<HTMLDivElement | null>,
  count: number,
): { window: RowWindow; remeasure: () => void } => {
  const [rows, setRows] = React.useState(INITIAL_WINDOW);
  const measureRef = React.useRef<() => void>(() => undefined);

  React.useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const measure = () => {
      const header = element.querySelector("thead");
      const next = rowWindow({
        scrollTop: element.scrollTop,
        viewportHeight: element.clientHeight,
        headerHeight: header instanceof HTMLElement ? header.offsetHeight : 0,
        rowHeight: ROW_HEIGHT,
        count,
        overscan: OVERSCAN_ROWS,
      });
      setRows((current) => (sameRowWindow(current, next) ? current : next));
    };
    measureRef.current = measure;
    measure();
    element.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      element.removeEventListener("scroll", measure);
      observer.disconnect();
      measureRef.current = () => undefined;
    };
  }, [count, scrollRef]);

  const remeasure = React.useCallback(() => measureRef.current(), []);
  return { window: rows, remeasure };
};

/**
 * The body of the sheet: as tall as the whole result (spacer rows above and
 * below), with only the rows in the window in the DOM. Owns the scroll
 * state, so scrolling re-renders this and nothing around it.
 */
const VirtualRows = ({
  scrollRef,
  count,
  loading,
  viewKey,
  store,
  ensureRange,
  columnIds,
  renderCell,
  selectedRows,
  onToggleRow,
  menuCell,
  pinned,
  rangeStore,
  settledRangeStore,
  fitting,
  columnSizing,
  onColumnSizingChange,
}: {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  count: number;
  loading: boolean;
  viewKey: string | null;
  store: TableBlockStore;
  ensureRange: (start: number, end: number) => void;
  columnIds: string[];
  renderCell: CellRenderer;
  selectedRows: Record<string, Item>;
  onToggleRow: (entry: TableRowEntry, selected: boolean) => void;
  menuCell: { column: string; rowKey: string } | null;
  pinned: readonly RowPinningAnchor[];
  rangeStore: ValueStore<RowRange>;
  settledRangeStore: ValueStore<RowRange>;
  fitting: boolean;
  columnSizing: ColumnSizingState;
  onColumnSizingChange: (next: ColumnSizingState) => void;
}) => {
  // The store is read during render (`getRow`); a memoizing compiler must
  // not cache those reads on the store's (unchanging) identity.
  "use no memo";

  // Re-render when a block lands or leaves.
  React.useSyncExternalStore(store.subscribe, store.getVersion);
  const {
    window: { start, end, visibleStart, visibleEnd },
    remeasure,
  } = useRowWindow(scrollRef, count);

  // A new view (search, filter, sort) starts at the top: the old scroll
  // position means nothing to it. Before paint, and re-measured at once, so
  // no frame shows the old position's window over the new rows.
  const viewKeyRef = React.useRef<string | null>(null);
  const [startedView, setStartedView] = React.useState<string | null>(null);
  React.useLayoutEffect(() => {
    if (viewKey === null || viewKeyRef.current === viewKey) return;
    const element = scrollRef.current;
    if (viewKeyRef.current !== null && element) element.scrollTop = 0;
    viewKeyRef.current = viewKey;
    remeasure();
    setStartedView(viewKey);
  }, [remeasure, scrollRef, viewKey]);

  // Ask for the rows drawn, once the window belongs to the current view.
  React.useEffect(() => {
    if (startedView === null || startedView !== viewKey) return;
    if (end > start) ensureRange(start, end);
  }, [end, ensureRange, start, startedView, viewKey]);

  // The footer reads the visible rows now; the anchors overlay once the
  // scroll rests, so a flick does not re-partition on every row.
  React.useEffect(() => {
    const range = { start: visibleStart, end: visibleEnd };
    rangeStore.set(range);
    const timer = setTimeout(() => settledRangeStore.set(range), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [rangeStore, settledRangeStore, visibleEnd, visibleStart]);

  const firstLoad = loading && count === 0;
  let drawnLoaded = false;
  const rows: React.ReactNode[] = [];
  for (let index = start; index < end; index += 1) {
    const entry = store.getRow(index);
    if (entry) drawnLoaded = true;
    rows.push(
      <VirtualRow
        key={index}
        index={index}
        entry={entry}
        columnIds={columnIds}
        renderCell={renderCell}
        selected={entry ? entry.key in selectedRows : false}
        menuColumn={entry && menuCell?.rowKey === entry.key ? menuCell.column : null}
        pinned={pinned}
        onToggle={onToggleRow}
      />,
    );
  }

  // The grid is in `auto` layout while any visible column has no width yet,
  // and in `fixed` layout at the recorded widths once every column has one.
  // A fit needs content to fit against: real rows, or the headers alone for
  // a result with none. Fitting against skeletons would size every column to
  // its header. Layout effect, not effect: the measurement and the switch to
  // fixed widths happen before the auto-layout frame is painted, so the
  // reader never sees the columns fitted and then re-fitted.
  const canFit = !loading && (drawnLoaded || count === 0);
  React.useLayoutEffect(() => {
    if (!fitting || !canFit) return;
    const root = scrollRef.current;
    if (!root) return;
    const measured = Array.from(
      root.querySelectorAll<HTMLTableCellElement>("th[data-column-id]"),
    ).map((cell) => ({
      id: cell.dataset.columnId ?? "",
      width: cell.getBoundingClientRect().width,
    }));
    const next = mergeMeasuredWidths(columnSizing, measured);
    if (next) onColumnSizingChange(next);
  }, [canFit, columnSizing, fitting, onColumnSizingChange, scrollRef]);

  if (firstLoad) {
    return (
      <TableBody>
        <SkeletonRows columnIds={columnIds} count={SKELETON_ROWS} />
      </TableBody>
    );
  }

  if (count === 0) {
    return (
      <TableBody>
        <TableRow>
          <TableCell colSpan={columnIds.length} className="h-24 text-center">
            No results.
          </TableCell>
        </TableRow>
      </TableBody>
    );
  }

  const paddingTop = start * ROW_HEIGHT;
  const paddingBottom = Math.max(0, count - end) * ROW_HEIGHT;

  return (
    <TableBody>
      {paddingTop > 0 && (
        <tr aria-hidden style={{ height: paddingTop }}>
          <td colSpan={columnIds.length} className="p-0" />
        </tr>
      )}
      {rows}
      {paddingBottom > 0 && (
        <tr aria-hidden style={{ height: paddingBottom }}>
          <td colSpan={columnIds.length} className="p-0" />
        </tr>
      )}
    </TableBody>
  );
};

const formatCount = (value: number) => value.toLocaleString();

/** "Rows 1,201–1,230 of 48,000": follows the scroll without re-rendering the page. */
const VisibleRows = ({
  rangeStore,
  total,
  sheetRows,
  countKnown,
}: {
  rangeStore: ValueStore<RowRange>;
  total: number;
  sheetRows: number;
  countKnown: boolean;
}) => {
  const range = React.useSyncExternalStore(rangeStore.subscribe, rangeStore.get);
  if (total === 0) return <span>No rows.</span>;
  const first = Math.min(range.start + 1, sheetRows);
  const last = Math.min(Math.max(range.end, first), sheetRows);
  return (
    <span className="tabular-nums">
      Rows {formatCount(first)}–{formatCount(last)} of {formatCount(total)}
      {countKnown ? "" : "+"}
      {sheetRows < total && ` (the first ${formatCount(sheetRows)} can be scrolled to; search, filter or sort to reach the rest)`}
    </span>
  );
};

/** The thin "working" sweep under the header, while any block is on its way. */
const FetchSweep = ({ store, loading }: { store: TableBlockStore; loading: boolean }) => {
  "use no memo";
  React.useSyncExternalStore(store.subscribe, store.getVersion);
  if (!loading && !store.fetching) return null;
  return (
    <div className="pointer-events-none absolute inset-x-px top-9 z-30 h-0.5 overflow-hidden rounded-full">
      <div className="h-full w-1/3 animate-task-sweep rounded-full bg-primary/70" />
    </div>
  );
};

/**
 * The anchors overlay, partitioned over the rows on screen once the scroll
 * rests (and again when a block fills them in).
 */
const AnchorsOverlayHost = ({
  tableId,
  anchors,
  store,
  settledRangeStore,
}: {
  tableId: string;
  anchors: readonly ThinTableAnchor[];
  store: TableBlockStore;
  settledRangeStore: ValueStore<RowRange>;
}) => {
  "use no memo";
  const range = React.useSyncExternalStore(settledRangeStore.subscribe, settledRangeStore.get);
  // Re-render when a block fills in the rows on screen.
  React.useSyncExternalStore(store.subscribe, store.getVersion);
  // No memo: this renders only when the scroll rests or a block lands, and
  // then the rows under it are what changed.
  const rows = store.rowsIn(range.start, range.end);
  const keys = new Map(rows.map((row) => [row.record, row.key]));
  const partition = partitionTableAnchors(
    anchors,
    rows.map((row) => row.record),
    (record) => keys.get(record) ?? "",
  );

  return <TableAnchorsOverlay tableId={tableId} anchors={anchors} partition={partition} />;
};

export const TableDatasetTable = (props: {
  table: TableDatasetFragment;
  /**
   * Id columns whose values are meshes: column name → the mesh collection
   * keying it (`TableDataset.keyedBy`). Their cells link to each mesh's page.
   */
  meshLinks?: ReadonlyMap<string, string>;
  /** The table's own row count (no search, no filter), once known. */
  onRowCount?: (rows: number) => void;
}) => {
  "use no memo";

  const [search, setSearch] = React.useState("");
  const [columnFilters, setColumnFilters] = React.useState<TableColumnFilters>({});
  // The cell a right-click landed on, for the context menu to act on.
  const [menuCell, setMenuCell] = React.useState<{ column: string; rowKey: string; value: unknown } | null>(null);
  const handleColumnFilterChange = React.useCallback(
    (columnName: string, filter: TableColumnFilter | null) =>
      setColumnFilters((current) => (filter ? setFilter(current, filter) : clearFilter(current, columnName))),
    [],
  );
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] =
    React.useState<VisibilityState>({});
  // Fitted once from the first rows, then kept — see `columnSizing.ts`.
  const [columnSizing, setColumnSizing] = React.useState<ColumnSizingState>({});
  const gridRef = React.useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = React.useState(false);
  // Ticked rows, record and all (see `toggleRowSelection`).
  const [selectedRows, setSelectedRows] = React.useState<Record<string, Item>>(
    {},
  );
  // What the grid shows, shared with the footer and the anchors overlay
  // without passing through this component's state.
  const [rangeStore] = React.useState(() =>
    createValueStore<RowRange>({ start: 0, end: 0 }, sameRowRange),
  );
  const [settledRangeStore] = React.useState(() =>
    createValueStore<RowRange>({ start: 0, end: 0 }, sameRowRange),
  );

  const columnNames = React.useMemo(
    () => props.table.columns.map((column) => column.name),
    [props.table.columns],
  );
  const rowKey = React.useCallback(
    (row: Item) => resolveRowKey(row, columnNames),
    [columnNames],
  );

  const {
    store,
    totalRowCount,
    countKnown,
    loading,
    error,
    viewKey,
    ensureRange,
    exportAsCsv,
  } = useDuckDbTable({
    table: props.table,
    sorting,
    search,
    columnFilters,
    rowKey,
  });
  const sheetRows = Math.min(totalRowCount, MAX_SHEET_ROWS);

  // What the table holds, whatever is searched for: the count of the view
  // with no search and no filter. Reported, not shown here — the page header
  // says it.
  const { onRowCount } = props;
  const unfiltered = search.trim() === "" && !hasActiveFilters(columnFilters);
  React.useEffect(() => {
    if (unfiltered && !loading && !error && countKnown) onRowCount?.(totalRowCount);
  }, [unfiltered, loading, error, countKnown, totalRowCount, onRowCount]);

  const handleColumnSortingChange = React.useCallback(
    (columnName: string, direction: SortDirection) => {
      setSorting((current) => {
        const existingIndex = current.findIndex(
          (entry) => entry.id === columnName,
        );

        if (direction === false) {
          return existingIndex === -1
            ? current
            : current.filter((entry) => entry.id !== columnName);
        }

        if (existingIndex === -1) {
          return [...current, { id: columnName, desc: direction === "desc" }];
        }

        return current.map((entry, index) =>
          index === existingIndex
            ? { ...entry, desc: direction === "desc" }
            : entry,
        );
      });
    },
    [],
  );

  const handleHideColumn = React.useCallback((columnName: string) => {
    setColumnVisibility((current) => ({ ...current, [columnName]: false }));
  }, []);

  // The thin projection of the table's coordinate anchors: enough for the
  // row markers and the overlay's collapsed pill. The full payload is the
  // overlay's business, fetched when it unfolds. Cache-first: anchors do not
  // change while the table is on screen.
  const { data: anchorsData } = useGetTableDatasetAnchorsQuery({
    variables: { id: props.table.id },
    fetchPolicy: "cache-first",
  });
  const anchors: readonly ThinTableAnchor[] =
    anchorsData?.tableDataset.anchors ?? EMPTY_ANCHORS;
  // Read once per anchor list; each drawn row is tested against these.
  const pinned = React.useMemo(() => rowPinningAnchors(anchors), [anchors]);

  const columns = React.useMemo(
    () =>
      calculateColumns(props.table.columns, {
        store: props.table.store,
        sorting,
        onColumnSortingChange: handleColumnSortingChange,
        onHideColumn: handleHideColumn,
        columnFilters,
        onColumnFilterChange: handleColumnFilterChange,
      }),
    [
      handleColumnSortingChange,
      handleHideColumn,
      columnFilters,
      handleColumnFilterChange,
      props.table.columns,
      props.table.store,
      sorting,
    ],
  );

  const renderCell = React.useMemo(() => createCellRenderer(props.meshLinks), [props.meshLinks]);

  const handleToggleRow = React.useCallback(
    (entry: TableRowEntry, selected: boolean) =>
      setSelectedRows((current) => toggleRowSelection(current, entry, selected)),
    [],
  );

  const selectedRowList = React.useMemo(
    () => Object.values(selectedRows),
    [selectedRows],
  );

  const clearSelection = React.useCallback(() => {
    setSelectedRows({});
  }, []);

  const clearGlobalSearch = React.useCallback(() => {
    setSearch("");
  }, []);

  React.useEffect(() => {
    setSearch("");
    setSorting([]);
    setSelectedRows({});
    // Another table is another sheet: its columns fit themselves afresh.
    setColumnSizing({});
  }, [props.table.id]);

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    // Headers only: the body is `VirtualRows`, read from the block cache.
    data: EMPTY_ROWS,
    columns,
    manualSorting: true,
    enableColumnResizing: true,
    // Live: the column follows the pointer while it is dragged, as a
    // spreadsheet's does, rather than snapping on release.
    columnResizeMode: "onChange",
    defaultColumn: { minSize: MIN_COLUMN_WIDTH },
    state: {
      sorting,
      columnVisibility,
      columnSizing,
    },
    getCoreRowModel: getCoreRowModel(),
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
  });

  const visibleColumnIds = table.getVisibleLeafColumns().map((column) => column.id);
  // A stable list while the columns do not change, so the memoized rows do
  // not all re-render on every render of this component.
  const visibleColumnKey = visibleColumnIds.join("\u0001");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rowColumnIds = React.useMemo(() => visibleColumnIds, [visibleColumnKey]);

  const fitting = unsizedColumns(visibleColumnIds, columnSizing).length > 0;

  const visibleExportColumns = React.useMemo(
    () =>
      props.table.columns
        .map((column) => column.name)
        .filter((columnName) => table.getColumn(columnName)?.getIsVisible()),
    // `table` is a stable instance, so hiding a column would not otherwise
    // recompute this and the export would carry the column it just lost.
    [columnVisibility, props.table.columns, table],
  );

  const downloadCsv = React.useCallback(
    (csv: string, suffix = "") => {
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const safeName = props.table.name
        .replace(/[^a-z0-9-_]+/gi, "_")
        .replace(/^_+|_+$/g, "");

      link.href = url;
      link.download = `${safeName || "tabledataset"}${suffix}_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
    [props.table.name],
  );

  const handleExportCsv = React.useCallback(async () => {
    setExporting(true);

    try {
      downloadCsv(await exportAsCsv(visibleExportColumns));
    } finally {
      setExporting(false);
    }
  }, [downloadCsv, exportAsCsv, visibleExportColumns]);

  // No query for this one — the picked rows are already in memory, and going
  // back to DuckDB could not reproduce a hand-picked selection anyway.
  const handleExportSelectionCsv = React.useCallback(() => {
    downloadCsv(rowsToCsv(selectedRowList, visibleExportColumns), "_selection");
  }, [downloadCsv, selectedRowList, visibleExportColumns]);

  // A column as people read it, for the filter chips and the cell menu.
  const columnLabels = new Map(props.table.columns.map((column) => [column.name, column.longName ?? column.name]));

  // What the Columns pill counts: data columns only (the gutter cannot hide).
  const hideableColumns = table.getAllColumns().filter((column) => column.getCanHide());
  const hiddenColumnCount = hideableColumns.filter((column) => !column.getIsVisible()).length;

  return (
    <div className="flex h-full w-full flex-col">
      {/* The same quiet row of pills as the Mikro home's filters
          (`core/ui/filter-bar`): what narrows is tinted, what does not is
          muted, and Clear shows once something narrows. */}
      <div className="flex flex-initial flex-wrap items-center gap-2 pb-3">
        <FilterSearchField value={search} onChange={setSearch} placeholder="Search all columns…" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <FilterTrigger active={hiddenColumnCount > 0} icon={Columns3} aria-label="Columns">
              {hiddenColumnCount > 0
                ? `${hideableColumns.length - hiddenColumnCount} of ${hideableColumns.length} columns`
                : "All columns"}
            </FilterTrigger>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
            {hideableColumns.map((column) => (
              <DropdownMenuCheckboxItem
                key={column.id}
                className="font-mono text-xs"
                checked={column.getIsVisible()}
                // Keep the menu open: hiding several columns is one errand.
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={(value) => column.toggleVisibility(!!value)}
              >
                {column.id}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* What narrows the rows, one chip per column, in the order set. */}
        {Object.values(columnFilters).map((filter) => (
          <span
            key={filter.column}
            className={cn(PILL_BUTTON, "inline-flex items-center border border-primary/40 bg-primary/10 pl-2.5 pr-1 text-xs text-foreground")}
          >
            <ListFilter className="h-3.5 w-3.5 text-primary" />
            <span className="max-w-56 truncate">{describeFilter(filter, columnLabels.get(filter.column))}</span>
            <button
              type="button"
              aria-label={`Remove the ${filter.column} filter`}
              className="rounded-full p-0.5 text-muted-foreground hover:bg-primary/15 hover:text-foreground"
              onClick={() => handleColumnFilterChange(filter.column, null)}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}

        {(search || hiddenColumnCount > 0 || hasActiveFilters(columnFilters)) && (
          <FilterClear
            onClear={() => {
              clearGlobalSearch();
              setColumnFilters({});
              table.resetColumnVisibility();
            }}
          />
        )}

        {error && <div className="text-xs text-destructive">{error.message}</div>}

        {/* Exports trail the filters: they act on what the filters leave. */}
        <div className="ml-auto flex items-center gap-2">
          {/* Only worth a control once there is a selection to export — an
              always visible button that is disabled most of the time reads as
              broken. */}
          {selectedRowList.length ? (
            <Button
              variant="outline"
              size="sm"
              className={cn(PILL_BUTTON, "border-primary/40 bg-primary/10 text-foreground hover:bg-primary/15")}
              onClick={handleExportSelectionCsv}
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              Export {selectedRowList.length} selected
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            className={cn(PILL_BUTTON, "text-muted-foreground")}
            onClick={handleExportCsv}
            disabled={loading || exporting || totalRowCount === 0}
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
            {exporting ? "Exporting…" : selectedRowList.length ? "Export all rows" : "Export as CSV"}
          </Button>
        </div>
      </div>

      {/* `relative` so the anchors overlay docks to the visible rows area, not
          the page. It must sit OUTSIDE the scroll container — inside it would
          scroll away with the rows and be clipped by the overflow — and
          outside `Table`'s own `relative overflow-x-auto` box, which is as
          tall as the whole table rather than the part on screen. */}
      <div className="relative flex min-h-0 flex-grow flex-col">
        {/* The rows are what scrolls — `min-h-0` lets this shrink below its
            content height so the search bar above and the footer below stay
            put. One box scrolls the rows both ways, framed like a sheet, so
            the header row can stick to its top (see `containerClassName`).
            One menu for the whole grid, not one per cell: a right-click
            records which cell it landed on, and the menu acts on that. */}
        <ContextMenu onOpenChange={(open) => !open && setMenuCell(null)}>
        <ContextMenuTrigger asChild>
        <div
          ref={gridRef}
          className="flex min-h-0 flex-grow flex-col overflow-auto rounded-lg border bg-background"
          onContextMenu={(event) => {
            const cell = (event.target as HTMLElement).closest<HTMLElement>("td[data-column-id]");
            const column = cell?.dataset.columnId;
            const rowKey = cell?.dataset.rowKey;
            const entry = rowKey ? store.rowByKey(rowKey) : undefined;
            // Not on a data cell (a header, the gutter, a placeholder): no menu.
            if (!column || !rowKey || GUTTER_COLUMNS.has(column) || !entry) {
              event.preventDefault();
              return;
            }
            setMenuCell({ column, rowKey, value: entry.record[column] });
          }}
        >
          {/* The table's width is the SUM of its columns, not the container's:
              in a fixed layout a 100% table hands its spare width out to the
              columns and quietly undoes what the reader just dragged. */}
          <Table
            className="flex-grow"
            containerClassName="overflow-visible"
            style={
              fitting
                ? undefined
                : { width: table.getTotalSize(), tableLayout: "fixed" }
            }
          >
            {/* Sticks to the top of the scroll box while the rows pass under
                it; opaque enough that a row behind it does not read through. */}
            <TableHeader className="sticky top-0 z-20 bg-muted/90 backdrop-blur-sm [&_tr]:border-b">
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className="group/row hover:bg-transparent">
                  {headerGroup.headers.map((header) => (
                    <TableHead
                      key={header.id}
                      data-column-id={header.column.id}
                      className={cn(
                        "relative h-9 text-xs text-muted-foreground",
                        gutterClasses(header.column.id),
                      )}
                      style={
                        columnSizing[header.column.id] !== undefined
                          ? { width: header.getSize() }
                          : undefined
                      }
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                      {header.column.getCanResize() && (
                        // The divider a spreadsheet has: drag to resize,
                        // double-click to fit the column to its content again.
                        //
                        // `inset-y-0`, never `h-full`: a percentage height
                        // inside a table cell resolves against a height the
                        // cell computes from its content, so `h-full` came
                        // out as zero and the handle could not be grabbed.
                        //
                        // The line is always drawn — faintly — because a
                        // control that appears only once the pointer is
                        // already on it cannot be found. The hit area is
                        // wider than the line it paints.
                        <div
                          role="separator"
                          aria-orientation="vertical"
                          aria-label={`Resize ${header.column.id}`}
                          title="Drag to resize · double-click to fit"
                          onMouseDown={header.getResizeHandler()}
                          onTouchStart={header.getResizeHandler()}
                          onDoubleClick={() => header.column.resetSize()}
                          className={cn(
                            "absolute inset-y-0 right-0 z-10 w-2 cursor-col-resize touch-none select-none",
                            "after:absolute after:inset-y-1 after:right-0 after:w-px after:bg-border after:transition-colors",
                            "group-hover/row:after:bg-muted-foreground/50",
                            "hover:after:w-0.5 hover:after:bg-primary",
                            header.column.getIsResizing() &&
                              "after:w-0.5 after:bg-primary",
                          )}
                        />
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            {/* While a new search, filter or sort runs, the old rows stay on
                screen until its first rows land; the sweep says it is working. */}
            <VirtualRows
              scrollRef={gridRef}
              count={sheetRows}
              loading={loading}
              viewKey={viewKey}
              store={store}
              ensureRange={ensureRange}
              columnIds={rowColumnIds}
              renderCell={renderCell}
              selectedRows={selectedRows}
              onToggleRow={handleToggleRow}
              menuCell={menuCell}
              pinned={pinned}
              rangeStore={rangeStore}
              settledRangeStore={settledRangeStore}
              fitting={fitting}
              columnSizing={columnSizing}
              onColumnSizingChange={setColumnSizing}
            />
          </Table>
        </div>
        </ContextMenuTrigger>
        {menuCell && (
          <CellMenu
            cell={menuCell}
            label={columnLabels.get(menuCell.column) ?? menuCell.column}
            current={columnFilters[menuCell.column]}
            onFilter={(filter) => handleColumnFilterChange(filter.column, filter)}
            onClearFilter={() => handleColumnFilterChange(menuCell.column, null)}
            selected={menuCell.rowKey in selectedRows}
            onToggleRow={() => {
              // The row may have been evicted while the menu was open (a new
              // search); then there is no record to keep, and nothing to tick.
              const entry = store.rowByKey(menuCell.rowKey);
              if (entry) handleToggleRow(entry, !(entry.key in selectedRows));
              else if (menuCell.rowKey in selectedRows) {
                setSelectedRows((current) => {
                  const next = { ...current };
                  delete next[menuCell.rowKey];
                  return next;
                });
              }
            }}
          />
        )}
        </ContextMenu>
        <FetchSweep store={store} loading={loading && totalRowCount > 0} />
        {anchors.length > 0 && (
          <AnchorsOverlayHost
            tableId={props.table.id}
            anchors={anchors}
            store={store}
            settledRangeStore={settledRangeStore}
          />
        )}
      </div>

      <div className="flex flex-initial items-center gap-2 pt-3 text-sm text-muted-foreground">
        {loading && totalRowCount === 0 ? (
          <Skeleton className="h-4 w-44" />
        ) : (
          <VisibleRows
            rangeStore={rangeStore}
            total={totalRowCount}
            sheetRows={sheetRows}
            countKnown={countKnown}
          />
        )}
        {/* Selections survive scrolling (and evictions), so the count has to
            be visible from anywhere — otherwise rows picked far up are
            exported unannounced. */}
        {selectedRowList.length ? (
          <>
            <span className="text-foreground">
              {selectedRowList.length} row(s) selected.
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2"
              onClick={clearSelection}
            >
              Clear
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
};

export default TableDatasetTable;
