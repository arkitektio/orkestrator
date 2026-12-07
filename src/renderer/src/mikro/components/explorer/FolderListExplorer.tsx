import { reportError } from "@/core/notify";
import { Badge } from "@/core/ui/badge";
import { Button } from "@/core/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/core/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/core/ui/dropdown-menu";
import { Input } from "@/core/ui/input";
import {
  ActionLabel,
  ActionTrigger,
  PageAction,
  PageActionGroup,
} from "@/core/ui/page-action";
import { cn } from "@/core/util/utils";
import { MikroArrayDataset, MikroFixture, MikroFile, MikroFolder, MikroSparseDataset, MikroTableDataset } from "@/core/linkers";

import { useTabActions } from "@/core/tabs/TabsProvider";
import { usePaneNavigate } from "@/core/tabs/usePaneNavigate";
import { Name } from "@/core/ui/name";
import { SmartObjectButtonProps } from "@/core/smart/buildSmartAdapters";
import { useDebounce } from "@/core/util/hooks/use-debounce";
import {
  ChildrenOrderDirection,
  ChildrenOrderField,
  ChildrenQuery,
  FolderChildKind,
  FolderFragment,
  GetFoldersDocument,
  useChildrenCountsQuery,
  useChildrenQuery,
  useCreateFolderMutation,
} from "@/mikro/api/graphql";
import { DragSession } from "@/core/dnd/engine";
import { useSelection, useSelectionSelector } from "@/core/dnd/selection/SelectionContext";
import { smartDragStructures } from "@/core/smart/dragPayload";
import { useSmartCanDrop, useSmartDrop } from "@/core/smart/hooks";
import { structure } from "@/core/smart/structure";
import { Structure } from "@/core/types";
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  ChevronDown,
  Columns2,
  Filter,
  File as FileIcon,
  Folder,
  FolderPlus,
  LayoutGrid,
  List,
  PenLine,
  RefreshCw,
  Search,
  Shapes,
  Share2,
  Grid3x3,
  Box,
  SortAsc,
  SortDesc,
  Table,
  Table2,
  Upload,
  X
} from "lucide-react";
import { createElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { datasetStoredBytes } from "../../specs";
import { useFileIntoFolder } from "../folder/useFileIntoFolder";
import { DatasetStoredSize } from "./DatasetStoredSize";
import { clickSelection, freeName, moveSelection, stepFocus } from "./explorerSelection";
import { InlineNameInput } from "./InlineNameInput";
import { isRenameable, useExplorerDelete, useExplorerRename } from "./useExplorerCommands";


type ViewMode = "grid" | "list" | "table";
// No "created" option: nothing in the `children` union carries a date —
// `File`, `ArrayDataset` and `TableDataset` have no `createdAt` at all — so
// offering it would silently sort by name instead.
type SortField = "name" | "kind" | "size";
type SortDirection = "asc" | "desc";
type FilterType = "all" | "folders" | "datasets" | "tables" | "files";

interface ExplorerFilters {
  type: FilterType;
  sortField: SortField;
  sortDirection: SortDirection;
}

/**
 * Everything the folder's header row shows: search, new folder, view mode,
 * refresh and paging. None of it lives in the explorer — the list is only the
 * list.
 */
interface FolderActionsProps {
  folder: FolderFragment;
  explorerState: ReturnType<typeof useFolderExplorer>;
}

interface FolderListExplorerProps {
  folder: FolderFragment;
  /** Every folder above this one: a folder among them cannot be filed here. */
  ancestorIds: readonly string[];
  explorerState: ReturnType<typeof useFolderExplorer>;
  /** Files picked with "Upload files…", to upload into this folder. */
  uploadFiles: (files: File[]) => void;
}

type RawChild = ChildrenQuery["children"][number];

/**
 * The child kinds the explorer renders. The union still carries the legacy
 * `Image`, which the UI no longer knows — narrowing here is what makes the
 * explorer skip it (and any future member) instead of drawing a nameless row.
 */
const RENDERABLE_KINDS = [
  "Folder",
  "File",
  "ArrayDataset",
  "TableDataset",
  "SparseDataset",
  "MeshCollection",
  "AnnotationCollection",
  "NetworkCollection",
  "Fixture",
] as const;

type ExplorerKind = (typeof RENDERABLE_KINDS)[number];
type ExplorerItem = Extract<RawChild, { __typename?: ExplorerKind }> & {
  __typename: ExplorerKind;
};

const isRenderable = (item: RawChild): item is ExplorerItem =>
  RENDERABLE_KINDS.includes(item.__typename as ExplorerKind);

/** A mesh or network collection's and a fixture's name is optional: their label is that, or what names their file. */
const itemName = (item: ExplorerItem) =>
  item.__typename === "MeshCollection" || item.__typename === "NetworkCollection" || item.__typename === "Fixture"
    ? item.label
    : item.name;

const formatFileSize = (fileSizeInBytes?: number | null) => {
  if (!fileSizeInBytes) return "-";

  let size = fileSizeInBytes;
  let unitIndex = -1;
  const byteUnits = ["kB", "MB", "GB", "TB", "PB"];

  do {
    size /= 1024;
    unitIndex++;
  } while (size > 1024 && unitIndex < byteUnits.length - 1);

  return `${Math.max(size, 0.1).toFixed(1)} ${byteUnits[unitIndex]}`;
};

const getItemTypeLabel = (item: ExplorerItem) => {
  switch (item.__typename) {
    case "Folder":
      return "Folder";
    case "ArrayDataset":
      return "Dataset";
    case "TableDataset":
      return "Table";
    case "SparseDataset":
      return "Sparse";
    case "MeshCollection":
      return "Meshes";
    case "AnnotationCollection":
      return "Annotations";
    case "NetworkCollection":
      return "Network";
    case "Fixture":
      return "Fixture";
    case "File":
      return "File";
  }
};

const getItemMeta = (item: ExplorerItem): React.ReactNode => {
  switch (item.__typename) {
    case "Folder":
      return item.description || "Nested folder";
    case "ArrayDataset": {
      const shape = item.shape.map((extent, index) => `${extent}${item.axisNames[index] ?? "?"}`).join(" ");
      if (datasetStoredBytes(item.dataArrays) === undefined) return shape;
      return (
        <>
          {shape} · <DatasetStoredSize dataArrays={item.dataArrays} axisNames={item.axisNames} />
        </>
      );
    }
    case "TableDataset":
      return item.description || item.axisNames.join(" × ");
    case "SparseDataset":
      return item.description || "Sparse dataset";
    case "MeshCollection":
      return "Mesh collection";
    case "AnnotationCollection":
      return "Annotation collection";
    case "NetworkCollection":
      return "Network collection";
    case "Fixture":
      return "Fixture";
    case "File":
      return item.contentType || formatFileSize(item.size);
  }
};

const ITEM_ICONS: Record<ExplorerKind, typeof Folder> = {
  Folder,
  ArrayDataset: Boxes,
  TableDataset: Table2,
  SparseDataset: Grid3x3,
  MeshCollection: Shapes,
  AnnotationCollection: PenLine,
  NetworkCollection: Share2,
  Fixture: Box,
  File: FileIcon,
};

/**
 * The structure identifier each kind drags as: the kinds with a smart model.
 * A mesh or annotation collection has none, so neither drags nor is ever
 * recognised in a drop. A fixture drags so it can be dropped on a scene.
 */
const KIND_IDENTIFIERS: Partial<Record<ExplorerKind, string>> = {
  Folder: "@mikro/folder",
  File: "@mikro/file",
  ArrayDataset: "@mikro/arraydataset",
  TableDataset: "@mikro/tabledataset",
  SparseDataset: "@mikro/sparsedataset",
  Fixture: "@mikro/fixture",
};

const structureKey = (identifier: string, id: string) => `${identifier}:${id}`;

/** Where each kind's detail page lives, for the kinds that have one. */
const KIND_LINKS: Partial<Record<ExplorerKind, (id: string) => string>> = {
  Folder: MikroFolder.linkBuilder,
  File: MikroFile.linkBuilder,
  ArrayDataset: MikroArrayDataset.linkBuilder,
  TableDataset: MikroTableDataset.linkBuilder,
  SparseDataset: MikroSparseDataset.linkBuilder,
  Fixture: MikroFixture.linkBuilder,
};

const KIND_OBJECT_BUTTONS: Partial<
  Record<ExplorerKind, React.FC<SmartObjectButtonProps>>
> = {
  Folder: MikroFolder.ObjectButton,
  File: MikroFile.ObjectButton,
  ArrayDataset: MikroArrayDataset.ObjectButton,
  TableDataset: MikroTableDataset.ObjectButton,
  SparseDataset: MikroSparseDataset.ObjectButton,
  Fixture: MikroFixture.ObjectButton,
};


/** One row's key in the explorer: unique across kinds, unlike a bare id. */
const itemKey = (item: { __typename: string; id: string }) => `${item.__typename}:${item.id}`;

/** The structure a row stands for, when its kind has a smart model. */
const structureOfItem = (item: ExplorerItem): Structure | null => {
  const identifier = KIND_IDENTIFIERS[item.__typename];
  return identifier ? structure(identifier, item.id, { label: itemName(item) }) : null;
};

/**
 * The row's own actions, revealed on hover: "open to the side" as a button of
 * its own — the one thing a file manager is asked for constantly — and the
 * ObjectButton for everything else, which is the same smart menu the row's
 * right-click gives. Nothing model-specific is hand-placed here; new actions
 * arrive as local actions and show up in both (see CLAUDE.md §3).
 *
 * `opacity-0` rather than unmounted: the ObjectButton's popover must survive
 * the pointer leaving the row, and a popover whose trigger unmounts closes.
 */
const ExplorerItemActions = (props: { item: ExplorerItem; className?: string }) => {
  const { openBeside } = useTabActions();
  const to = KIND_LINKS[props.item.__typename]?.(props.item.id);
  const ObjectButton = KIND_OBJECT_BUTTONS[props.item.__typename];

  if (!to && !ObjectButton) return null;

  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-lg border border-border/60 bg-background/95 p-0.5 opacity-0 shadow-sm backdrop-blur transition-opacity",
        "group-hover:opacity-100 focus-within:opacity-100 [&:has([data-state=open])]:opacity-100",
        props.className,
      )}
      // The row is a drag source and selects on click; the actions are neither.
      draggable={false}
      onDragStart={(event) => event.preventDefault()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {to ? (
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          title="Open to the side"
          aria-label="Open to the side"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            openBeside(to, { label: itemName(props.item), evict: true });
          }}
        >
          <Columns2 className="h-3.5 w-3.5" />
        </Button>
      ) : null}
      {ObjectButton ? (
        <ObjectButton object={props.item} variant="ghost" className="h-7 w-7" />
      ) : null}
    </div>
  );
};

const ExplorerItemIcon = (props: { kind: ExplorerKind; className?: string }) => {
  return (
    <span
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/40 text-muted-foreground",
        props.className,
      )}
    >
      {createElement(ITEM_ICONS[props.kind], { className: "h-4 w-4" })}
    </span>
  );
};

/**
 * The explorer draws its own selection (a tinted row), so the smart card's
 * numbered corner badge and ring (a frame around the whole line) are switched
 * off on its rows. The card keeps
 * everything else: drag source, drop target, right-click menu.
 */
const QUIET_SELECTION = "selected:ring-0! selected:ring-offset-0! selected:outline-none! selected:shadow-none! selected:after:hidden!";

const ExplorerItemSmart = (props: {
  item: ExplorerItem;
  children: React.ReactNode;
}) => {
  switch (props.item.__typename) {
    case "Folder":
      return <MikroFolder.Smart object={props.item} className={QUIET_SELECTION}>{props.children}</MikroFolder.Smart>;
    case "ArrayDataset":
      return <MikroArrayDataset.Smart object={props.item} className={QUIET_SELECTION}>{props.children}</MikroArrayDataset.Smart>;
    case "TableDataset":
      return <MikroTableDataset.Smart object={props.item} className={QUIET_SELECTION}>{props.children}</MikroTableDataset.Smart>;
    case "File":
      return <MikroFile.Smart object={props.item} className={QUIET_SELECTION}>{props.children}</MikroFile.Smart>;
    case "Fixture":
      return <MikroFixture.Smart object={props.item} className={QUIET_SELECTION}>{props.children}</MikroFixture.Smart>;
    // Mesh and annotation collections have no smart model yet.
    default:
      return <>{props.children}</>;
  }
};

/** What a row needs from the explorer: its state, and where its clicks go. */
type RowState = {
  item: ExplorerItem;
  selected: boolean;
  focused: boolean;
  /** The rename field, when this row is being renamed. */
  renaming: React.ReactNode | null;
  onClick: (event: React.MouseEvent) => void;
  onDoubleClick: () => void;
};

/**
 * The row as a file manager draws it: a tint, never a frame around the line.
 * Selected rows are tinted; a focused row that is not selected (Ctrl+arrows
 * walk without selecting) gets the hover tint, so the keys stay visible.
 */
const rowStateClasses = (row: Pick<RowState, "selected" | "focused">) =>
  cn(
    "select-none",
    row.selected
      ? "bg-primary/10 hover:bg-primary/15"
      : row.focused
        ? "group-focus/explorer:bg-muted/40 hover:bg-muted/30"
        : "hover:bg-muted/30",
  );

const ExplorerGridItem = (props: RowState) => {
  return (
    <ExplorerItemSmart item={props.item}>
      <div
        data-explorer-key={itemKey(props.item)}
        onClick={props.onClick}
        onDoubleClick={props.onDoubleClick}
        className={cn(
          "group relative rounded-xl border border-border/60 bg-background/70 p-3 transition-colors",
          rowStateClasses(props),
          props.selected && "border-primary/50",
        )}
      >
        <ExplorerItemActions item={props.item} className="absolute right-2 top-2 z-10" />
        <div className="flex flex-col items-start gap-3">
          <ExplorerItemIcon kind={props.item.__typename} className="h-12 w-12 rounded-xl" />
          <div className="w-full min-w-0">
            {props.renaming ?? (
              <span
                data-explorer-name
                className="line-clamp-2 text-sm font-medium text-foreground"
              >
                {itemName(props.item)}
              </span>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {getItemTypeLabel(props.item)}
            </p>
          </div>
        </div>
      </div>
    </ExplorerItemSmart>
  );
};

const ExplorerListItem = (props: RowState & { detailed?: boolean }) => {
  return (
    <ExplorerItemSmart item={props.item}>
      <div
        data-explorer-key={itemKey(props.item)}
        onClick={props.onClick}
        onDoubleClick={props.onDoubleClick}
        className={cn(
          "group relative grid items-center gap-3 border-b border-border/50 px-3 py-2 transition-colors",
          rowStateClasses(props),
          props.detailed
            ? "grid-cols-[minmax(0,1.6fr)_120px_minmax(0,0.9fr)]"
            : "grid-cols-[minmax(0,1fr)_120px]",
        )}
      >
        <ExplorerItemActions
          item={props.item}
          className="absolute right-3 top-1/2 z-10 -translate-y-1/2"
        />
        <div className="flex min-w-0 items-center gap-3">
          <ExplorerItemIcon kind={props.item.__typename} />
          <div className="min-w-0 flex-1">
            {props.renaming ?? (
              <span
                data-explorer-name
                className="block min-w-0 text-sm font-medium text-foreground"
              >
                <Name>{itemName(props.item)}</Name>
              </span>
            )}
            <p className="truncate text-xs text-muted-foreground">
              {getItemMeta(props.item)}
            </p>
          </div>
        </div>
        <div className="text-xs text-muted-foreground">{getItemTypeLabel(props.item)}</div>
        {props.detailed ? (
          <div className="truncate text-xs text-muted-foreground">
            {props.item.__typename === "File"
              ? formatFileSize(props.item.size)
              : getItemMeta(props.item)}
          </div>
        ) : null}
      </div>
    </ExplorerItemSmart>
  );
};

/**
 * The folder being named, before it exists: drawn where the new folder will
 * be, in the view's own shape, with the name field open.
 */
const PendingFolder = (props: { viewMode: ViewMode; field: React.ReactNode }) => {
  if (props.viewMode === "grid") {
    return (
      <div className="rounded-xl border border-primary/50 bg-primary/5 p-3">
        <div className="flex flex-col items-start gap-3">
          <ExplorerItemIcon kind="Folder" className="h-12 w-12 rounded-xl" />
          <div className="w-full min-w-0">
            {props.field}
            <p className="mt-1 text-xs text-muted-foreground">Folder</p>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div
      className={cn(
        "grid items-center gap-3 border-b border-border/50 bg-primary/5 px-3 py-2",
        props.viewMode === "table"
          ? "grid-cols-[minmax(0,1.6fr)_120px_minmax(0,0.9fr)]"
          : "grid-cols-[minmax(0,1fr)_120px]",
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <ExplorerItemIcon kind="Folder" />
        <div className="min-w-0 flex-1">
          {props.field}
          <p className="truncate text-xs text-muted-foreground">New folder</p>
        </div>
      </div>
      <div className="text-xs text-muted-foreground">Folder</div>
    </div>
  );
};

/**
 * A clickable column heading: the column IS the control. Clicking it opens the
 * sort directions for that column, and the Type column carries the type filter
 * as well — so narrowing the list happens over the list, not in the page's
 * action row where you cannot see what you are narrowing.
 */
const ExplorerColumnHeader = (props: {
  label: string;
  field: SortField;
  directions: { value: SortDirection; label: string }[];
  filters: ExplorerFilters;
  updateFilters: (updates: Partial<ExplorerFilters>) => void;
  className?: string;
  /**
   * The narrowing this column is applying, when it is applying one. The
   * heading then reads as the filter rather than as the column ("Folders",
   * not "Type") and grows a clear button, so a list that is hiding rows never
   * looks like a list that simply has none.
   */
  filter?: { label: string; onClear: () => void } | null;
  /** Extra menu rows under the sort block — the Type column's filter. */
  children?: React.ReactNode;
}) => {
  const sorted = props.filters.sortField === props.field;
  const filter = props.filter;

  return (
    <div className={cn("flex min-w-0 items-center gap-1", props.className)}>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex min-w-0 items-center gap-1 rounded px-1 py-0.5 text-xs font-medium uppercase tracking-[0.12em] transition-colors",
            "hover:text-foreground data-[state=open]:text-foreground",
            filter
              ? "bg-primary/10 text-primary hover:text-primary"
              : sorted
                ? "text-foreground"
                : "text-muted-foreground",
          )}
        >
          {filter ? <Filter className="h-3 w-3 shrink-0" /> : null}
          <span className="truncate">{filter ? filter.label : props.label}</span>
          {sorted ? (
            props.filters.sortDirection === "asc" ? (
              <SortAsc className="h-3 w-3 shrink-0" />
            ) : (
              <SortDesc className="h-3 w-3 shrink-0" />
            )
          ) : (
            <ChevronDown className="h-3 w-3 shrink-0 opacity-40" />
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Sort by {props.label.toLowerCase()}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          // Empty while another column holds the sort, so neither direction
          // reads as checked on a column that is not sorting anything.
          value={sorted ? props.filters.sortDirection : ""}
          onValueChange={(value) =>
            props.updateFilters({
              sortField: props.field,
              sortDirection: value as SortDirection,
            })
          }
        >
          {props.directions.map((direction) => (
            <DropdownMenuRadioItem key={direction.value} value={direction.value}>
              {direction.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {props.children}
      </DropdownMenuContent>
    </DropdownMenu>
    {/* A sibling of the trigger, not a child: a button inside a button is
        invalid, and Radix would hand it the trigger's click anyway. */}
    {filter ? (
      <button
        type="button"
        onClick={filter.onClear}
        title={`Clear ${props.label.toLowerCase()} filter`}
        aria-label={`Clear ${props.label.toLowerCase()} filter`}
        className="shrink-0 rounded p-0.5 text-primary/70 transition-colors hover:bg-primary/10 hover:text-primary"
      >
        <X className="h-3 w-3" />
      </button>
    ) : null}
    </div>
  );
};

/** One narrowing in force, with the button that lifts it. */
const ExplorerFilterChip = (props: { label: string; onClear: () => void }) => (
  <span className="flex min-w-0 items-center gap-1 rounded-full bg-primary/10 py-0.5 pl-2 pr-1 text-primary">
    <Filter className="h-3 w-3 shrink-0" />
    <span className="truncate">{props.label}</span>
    <button
      type="button"
      onClick={props.onClear}
      title={`Clear ${props.label}`}
      aria-label={`Clear ${props.label}`}
      className="shrink-0 rounded-full p-0.5 transition-colors hover:bg-primary/20"
    >
      <X className="h-3 w-3" />
    </button>
  </span>
);

const TYPE_FILTERS: { value: FilterType; label: string; icon?: typeof Folder }[] = [
  { value: "all", label: "Everything" },
  { value: "folders", label: "Folders", icon: Folder },
  { value: "datasets", label: "Datasets", icon: Boxes },
  { value: "tables", label: "Tables", icon: Table2 },
  { value: "files", label: "Files", icon: FileIcon },
];

/**
 * The header row over the contents. It replaces the old "Large icons / List /
 * Details" label — which only said what you could already see — and, in the
 * list and table views, lines its cells up with the columns beneath: `px-5` is
 * the scroll container's `p-2` plus each row's `px-3`.
 */
const ExplorerColumns = (props: {
  viewMode: ViewMode;
  filters: ExplorerFilters;
  updateFilters: (updates: Partial<ExplorerFilters>) => void;
  getTypeCount: (type: FilterType) => number;
}) => {
  const shared = { filters: props.filters, updateFilters: props.updateFilters };

  const name = (
    <ExplorerColumnHeader
      {...shared}
      label="Name"
      field="name"
      directions={[
        { value: "asc", label: "A → Z" },
        { value: "desc", label: "Z → A" },
      ]}
    />
  );

  const type = (
    <ExplorerColumnHeader
      {...shared}
      label="Type"
      field="kind"
      directions={[
        { value: "asc", label: "Folders first" },
        { value: "desc", label: "Files first" },
      ]}
      filter={
        props.filters.type === "all"
          ? null
          : {
              label:
                TYPE_FILTERS.find(({ value }) => value === props.filters.type)?.label ??
                props.filters.type,
              onClear: () => props.updateFilters({ type: "all" }),
            }
      }
    >
      <DropdownMenuSeparator />
      <DropdownMenuLabel className="text-xs text-muted-foreground">Show</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={props.filters.type}
        onValueChange={(value) => props.updateFilters({ type: value as FilterType })}
      >
        {TYPE_FILTERS.map(({ value, label, icon: Icon }) => (
          <DropdownMenuRadioItem key={value} value={value}>
            <span className="flex min-w-0 flex-1 items-center gap-2">
              {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : null}
              <span className="truncate">{label}</span>
            </span>
            <span className="ml-2 text-xs text-muted-foreground">
              {props.getTypeCount(value)}
            </span>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </ExplorerColumnHeader>
  );

  const details = (
    <ExplorerColumnHeader
      {...shared}
      label="Details"
      field="size"
      directions={[
        { value: "desc", label: "Largest first" },
        { value: "asc", label: "Smallest first" },
      ]}
    />
  );

  // No columns to line up with in the grid: the two controls sit together.
  if (props.viewMode === "grid") {
    return (
      <div className="flex items-center gap-2 border-b border-border/70 px-4 py-2">
        {name}
        {type}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid items-center gap-3 border-b border-border/70 px-5 py-2",
        props.viewMode === "table"
          ? "grid-cols-[minmax(0,1.6fr)_120px_minmax(0,0.9fr)]"
          : "grid-cols-[minmax(0,1fr)_120px]",
      )}
    >
      {name}
      {type}
      {props.viewMode === "table" ? details : null}
    </div>
  );
};


/** Keys a field is typing with: never the explorer's. */
const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.closest("input, textarea, select") !== null);

/** How long the second, separate click on a selected name waits before renaming. */
const SLOW_CLICK_MS = 500;

export const FolderListExplorer = (props: FolderListExplorerProps) => {
  const navigate = usePaneNavigate();
  const fileInto = useFileIntoFolder();
  const rename = useExplorerRename();
  const [createFolder] = useCreateFolderMutation({ refetchQueries: [GetFoldersDocument] });

  const {
    filters,
    updateFilters,
    getTypeCount,
    setSearchInput,
    viewMode,
    setViewMode,
    loading,
    error,
    filteredAndSortedData: items,
    refetch,
    debouncedSearch,
    totalCount,
    creating,
    setCreating,
  } = props.explorerState;

  // The server counts what the search and the type filter page through, so
  // the footer says how many there are, not how many this page holds.
  const totalItems = totalCount ?? items.length;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  /* ---------------------------------------------------------------- */
  /* Selection: the app's, so a drag and the smart menu act on it.     */
  /* ---------------------------------------------------------------- */

  const storeSelection = useSelectionSelector((state) => state.selection);
  const setSelection = useSelectionSelector((state) => state.setSelection);
  const toggleBSelection = useSelectionSelector((state) => state.toggleBSelection);

  const order = useMemo(() => items.map(itemKey), [items]);
  const { itemByKey, rowKeyOfStructure } = useMemo(() => {
    const itemByKey = new Map<string, ExplorerItem>();
    const rowKeyOfStructure = new Map<string, string>();
    for (const item of items) {
      itemByKey.set(itemKey(item), item);
      const identifier = KIND_IDENTIFIERS[item.__typename];
      if (identifier) rowKeyOfStructure.set(structureKey(identifier, item.id), itemKey(item));
    }
    return { itemByKey, rowKeyOfStructure };
  }, [items]);

  /** The rows of this page that are selected, in display order. */
  const selectedKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const entry of storeSelection) {
      const key = rowKeyOfStructure.get(structureKey(entry.identifier, entry.id));
      if (key) keys.add(key);
    }
    return order.filter((key) => keys.has(key));
  }, [storeSelection, rowKeyOfStructure, order]);
  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  /** The selected rows as structures: what Delete acts on. */
  const selectedStructures = useMemo(
    () =>
      selectedKeys
        .map((key) => itemByKey.get(key))
        .map((item) => (item ? structureOfItem(item) : null))
        .filter((entry): entry is Structure => entry !== null),
    [selectedKeys, itemByKey],
  );

  const anchorRef = useRef<string | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  /**
   * Put `keys` in the store. A plain pick replaces whatever was selected,
   * anywhere; a Ctrl/⌘ pick keeps what is selected outside this folder.
   */
  const applySelection = useCallback(
    (keys: string[], keepOutside: boolean) => {
      const mine = keys
        .map((key) => itemByKey.get(key))
        .map((item) => (item ? structureOfItem(item) : null))
        .filter((entry): entry is Structure => entry !== null);
      const outside = keepOutside
        ? storeSelection.filter(
            (entry) => !rowKeyOfStructure.has(structureKey(entry.identifier, entry.id)),
          )
        : [];
      setSelection([...outside, ...mine]);
    },
    [itemByKey, rowKeyOfStructure, storeSelection, setSelection],
  );

  const clearSelection = useCallback(() => {
    anchorRef.current = null;
    setSelection([]);
  }, [setSelection]);

  /* ---------------------------------------------------------------- */
  /* Opening, renaming, creating, deleting                             */
  /* ---------------------------------------------------------------- */

  const open = useCallback(
    (item: ExplorerItem) => {
      const to = KIND_LINKS[item.__typename]?.(item.id);
      if (to) navigate(to);
    },
    [navigate],
  );

  const goUp = useCallback(() => {
    if (props.folder.parent) navigate(MikroFolder.linkBuilder(props.folder.parent.id));
  }, [navigate, props.folder.parent]);

  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const renameTimer = useRef<number | null>(null);
  const cancelRenameTimer = () => {
    if (renameTimer.current !== null) window.clearTimeout(renameTimer.current);
    renameTimer.current = null;
  };
  useEffect(() => cancelRenameTimer, []);

  const startRename = useCallback(
    (key: string | null) => {
      const item = key ? itemByKey.get(key) : undefined;
      if (!key || !item || !isRenameable(item.__typename)) return;
      setCreating(false);
      setRenamingKey(key);
    },
    [itemByKey, setCreating],
  );

  /** Back to the list after a field closes, so the keys keep working. */
  const refocus = () => containerRef.current?.focus({ preventScroll: true });

  const commitRename = async (item: ExplorerItem, name: string) => {
    if (!isRenameable(item.__typename)) return;
    try {
      await rename(item.__typename, item.id, name);
    } catch (renameError) {
      reportError(renameError, "Couldn't rename it");
      throw renameError;
    }
    setRenamingKey(null);
    refocus();
  };

  const newFolderName = useMemo(
    () =>
      freeName(
        "New folder",
        items.filter((item) => item.__typename === "Folder").map((item) => itemName(item) ?? ""),
      ),
    [items],
  );

  const commitCreate = async (name: string) => {
    let id: string | undefined;
    try {
      const result = await createFolder({
        variables: { input: { name, parent: props.folder.id } },
      });
      id = result.data?.createFolder.id;
      await refetch();
    } catch (createError) {
      reportError(createError, "Couldn't create the folder");
      throw createError;
    }
    setCreating(false);
    if (id) {
      // The new folder is what you are working with now, as in any file manager.
      const key = `Folder:${id}`;
      anchorRef.current = key;
      setFocusedKey(key);
      setSelection([structure("@mikro/folder", id, { label: name })]);
    }
    refocus();
  };

  const { deleteSelected, canDelete, confirmationDialogs } = useExplorerDelete(
    selectedStructures,
    () => void refetch(),
  );

  /* ---------------------------------------------------------------- */
  /* Mouse                                                             */
  /* ---------------------------------------------------------------- */

  const rowClick = (item: ExplorerItem) => (event: React.MouseEvent) => {
    // The row owns its clicks: the smart card under it would otherwise also
    // toggle on Shift, its own convention elsewhere in the app.
    event.stopPropagation();
    // The keys work on the list: take the focus explicitly rather than
    // trusting the click to land it on the container.
    containerRef.current?.focus({ preventScroll: true });
    const key = itemKey(item);
    // Alt picks a partner (the "b" selection): what Ctrl+Shift does on a
    // smart card elsewhere, which here is the range-add of a file manager.
    if (event.altKey) {
      const entry = structureOfItem(item);
      if (entry) toggleBSelection(entry);
      return;
    }
    const modifiers = { range: event.shiftKey, toggle: event.ctrlKey || event.metaKey };
    const wasOnlySelection =
      !modifiers.range && !modifiers.toggle && selectedKeys.length === 1 && selectedKeys[0] === key;

    const step = clickSelection(order, selectedKeys, anchorRef.current, key, modifiers);
    anchorRef.current = step.anchor;
    applySelection(step.selected, modifiers.toggle);
    setFocusedKey(key);

    cancelRenameTimer();
    // A second, unhurried click on the name of the one selected item renames
    // it. A double click cancels this and opens instead.
    if (
      wasOnlySelection &&
      event.detail === 1 &&
      event.target instanceof HTMLElement &&
      event.target.closest("[data-explorer-name]") &&
      isRenameable(item.__typename)
    ) {
      renameTimer.current = window.setTimeout(() => startRename(key), SLOW_CLICK_MS);
    }
  };

  const rowDoubleClick = (item: ExplorerItem) => () => {
    cancelRenameTimer();
    open(item);
  };

  /* ---------------------------------------------------------------- */
  /* Keyboard: on the list itself, never while a field has the keys.  */
  /* ---------------------------------------------------------------- */

  const gridColumns = () => {
    if (viewMode !== "grid" || !gridRef.current) return 1;
    const template = getComputedStyle(gridRef.current).gridTemplateColumns;
    return Math.max(1, template.split(" ").filter(Boolean).length);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    // React bubbles keys out of portals along the component tree: a row's
    // ObjectButton menu or partner panel is drawn elsewhere in the page but
    // still "inside" this list. Only keys from the list's own DOM count.
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
    if (isTypingTarget(event.target)) return;
    // A focused button inside a row (its hover actions) keeps its own keys;
    // the ones that change or leave the folder only act on the list itself.
    const onList = event.target === event.currentTarget;
    const mod = event.ctrlKey || event.metaKey;
    const focusIndex = focusedKey ? order.indexOf(focusedKey) : -1;

    switch (event.key) {
      case "ArrowUp":
      case "ArrowDown":
      case "ArrowLeft":
      case "ArrowRight":
      case "Home":
      case "End": {
        if (event.key === "ArrowUp" && event.altKey) {
          event.preventDefault();
          goUp();
          return;
        }
        const next = stepFocus(order.length, focusIndex, event.key, gridColumns());
        if (next < 0) return;
        event.preventDefault();
        const key = order[next];
        const step = moveSelection(order, selectedKeys, anchorRef.current, key, {
          range: event.shiftKey,
          toggle: mod,
        });
        anchorRef.current = step.anchor;
        if (!(mod && !event.shiftKey)) applySelection(step.selected, false);
        setFocusedKey(key);
        return;
      }
      case "Enter": {
        if (!onList) return;
        const item = focusedKey ? itemByKey.get(focusedKey) : undefined;
        if (item) {
          event.preventDefault();
          open(item);
        }
        return;
      }
      case "F2": {
        if (!onList) return;
        event.preventDefault();
        startRename(
          focusedKey && selectedSet.has(focusedKey)
            ? focusedKey
            : selectedKeys.length === 1
              ? selectedKeys[0]
              : focusedKey,
        );
        return;
      }
      case "Delete": {
        if (!onList || !canDelete) return;
        event.preventDefault();
        void deleteSelected();
        return;
      }
      case "Backspace": {
        if (!onList) return;
        event.preventDefault();
        goUp();
        return;
      }
      case "Escape": {
        if (selectedKeys.length === 0) return;
        event.preventDefault();
        clearSelection();
        return;
      }
      case "a":
      case "A": {
        if (!mod) return;
        event.preventDefault();
        anchorRef.current = order[0] ?? null;
        applySelection(order, false);
        return;
      }
      case "n":
      case "N": {
        if (!mod || !event.shiftKey) return;
        event.preventDefault();
        setRenamingKey(null);
        setCreating(true);
        return;
      }
    }
  };

  // Keep the focused row on screen as the arrows walk past the edge.
  useEffect(() => {
    if (!focusedKey) return;
    containerRef.current
      ?.querySelector(`[data-explorer-key="${CSS.escape(focusedKey)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [focusedKey]);

  // Starting a new folder takes the keys from wherever they were.
  useEffect(() => {
    if (creating) setRenamingKey(null);
  }, [creating]);

  /* ---------------------------------------------------------------- */
  /* Dropping structures in: filed into this folder.                   */
  /* ---------------------------------------------------------------- */

  /**
   * What this folder already holds, by structure key — plus the folder
   * itself, which can never be filed into itself.
   */
  const members = useMemo(() => {
    const keys = new Set<string>([structureKey("@mikro/folder", props.folder.id)]);
    for (const child of items) {
      const identifier = KIND_IDENTIFIERS[child.__typename];
      if (identifier) keys.add(structureKey(identifier, child.id));
    }
    return keys;
  }, [items, props.folder.id]);

  const isMember = useCallback(
    (entry: Structure) => members.has(structureKey(entry.identifier, entry.id)),
    [members],
  );

  /**
   * A drag that only moves things already in this folder is a drag *within*
   * the list — dropping a row on a nested folder, say. Filing them here again
   * would be a no-op, so the explorer turns the drag down entirely: no drop,
   * and (since `canDrop` is gated too) no overlay flashing over the rows while
   * the pointer travels between them. The row underneath keeps the drop, as
   * the innermost target always does.
   *
   * An external drag is accepted on sight: what it carries is unreadable until
   * it lands.
   */
  const acceptsDrop = useCallback(
    (session: DragSession) => {
      const structures = smartDragStructures(session);
      return structures === null || structures.some((item) => !isMember(item));
    },
    [isMember],
  );

  const canDrop = useSmartCanDrop(acceptsDrop);
  const [{ isOver }, dropRef] = useSmartDrop(
    (structures: Structure[]) => {
      fileInto(
        structures,
        { id: props.folder.id, ancestorIds: props.ancestorIds },
        isMember,
      )
        .then((filed) => {
          if (filed > 0) void refetch();
        })
        .catch((dropError) => reportError(dropError, "Couldn't move the items into the folder"));
    },
    { accepts: acceptsDrop },
  );

  const explorerDropRef = useCallback(
    (node: HTMLDivElement | null) => {
      dropRef(node);
    },
    [dropRef],
  );

  /* ---------------------------------------------------------------- */
  /* Rendering                                                         */
  /* ---------------------------------------------------------------- */

  const rowState = (item: ExplorerItem): RowState => {
    const key = itemKey(item);
    return {
      item,
      selected: selectedSet.has(key),
      focused: focusedKey === key,
      renaming:
        renamingKey === key ? (
          <InlineNameInput
            aria-label="New name"
            initial={itemName(item) ?? ""}
            keepExtension={item.__typename === "File"}
            onCommit={(name) => commitRename(item, name)}
            onCancel={() => {
              setRenamingKey(null);
              refocus();
            }}
          />
        ) : null,
      onClick: rowClick(item),
      onDoubleClick: rowDoubleClick(item),
    };
  };

  const pending = creating ? (
    <PendingFolder
      viewMode={viewMode}
      field={
        <InlineNameInput
          aria-label="Folder name"
          initial={newFolderName}
          onCommit={commitCreate}
          onCancel={() => {
            setCreating(false);
            refocus();
          }}
        />
      }
    />
  ) : null;

  return (
    <div className="flex h-full w-full min-h-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-background/80 shadow-sm">
      <div
        className="relative flex min-h-0 w-full flex-1 flex-col"
        ref={explorerDropRef}
      >
        {canDrop ? (
          <div
            className={cn(
              "pointer-events-none absolute inset-3 z-20 rounded-2xl border border-dashed border-success/60 bg-success/8 transition-opacity",
              isOver ? "opacity-100" : "opacity-70",
            )}
          >
            <div className="absolute inset-x-6 top-6 rounded-xl border border-success/40 bg-background/95 px-4 py-3 shadow-lg backdrop-blur">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-success/15 text-success">
                  <Folder className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-medium text-foreground">
                    {isOver ? "Release to file items in this folder" : "Drop datasets, files or folders here"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Supported: datasets, tables, files and nested folders
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        <div className="flex min-h-0 w-full flex-1 flex-col">
          <ExplorerColumns
            viewMode={viewMode}
            filters={filters}
            updateFilters={updateFilters}
            getTypeCount={getTypeCount}
          />

          {/* Right-click on a row is the row's smart menu (the app-wide
              surface claims it first, in the capture phase, and prevents
              the default). What reaches this trigger is a right-click on
              empty space: the folder's own menu. */}
          <ContextMenu>
            <ContextMenuTrigger asChild>
              <div
                ref={containerRef}
                tabIndex={0}
                role="listbox"
                aria-multiselectable
                aria-label={`Contents of ${props.folder.name}`}
                onKeyDown={onKeyDown}
                onClick={(event) => {
                  // A click on empty space lets go of the selection.
                  if (
                    event.target instanceof Element &&
                    !event.target.closest("[data-explorer-key]")
                  ) {
                    clearSelection();
                  }
                }}
                className="group/explorer flex-1 overflow-auto p-2 outline-none"
              >
                {viewMode === "grid" ? (
                  <div
                    ref={gridRef}
                    className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
                  >
                    {pending}
                    {items.map((child) => (
                      <ExplorerGridItem key={itemKey(child)} {...rowState(child)} />
                    ))}
                  </div>
                ) : (
                  <div>
                    {pending}
                    {items.map((child) => (
                      <ExplorerListItem
                        key={itemKey(child)}
                        {...rowState(child)}
                        detailed={viewMode === "table"}
                      />
                    ))}
                  </div>
                )}

                {loading && (
                  <div className="flex items-center justify-center py-12">
                    <RefreshCw className="h-6 w-6 animate-spin" />
                    <span className="ml-2">Loading...</span>
                  </div>
                )}

                {error && (
                  <div className="flex items-center justify-center py-12 text-destructive">
                    {error.message}
                  </div>
                )}

                {items.length === 0 && !creating && !loading && !error && (
                  <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                    <Folder className="mb-3 h-12 w-12" />
                    <div className="text-lg font-medium">This folder is empty</div>
                    <div className="mt-1 text-sm">
                      {debouncedSearch || filters.type !== "all"
                        ? "Try adjusting the search or active filter"
                        : "Drag datasets, tables or folders here, drop files from your computer to upload them, or right-click for a new folder"}
                    </div>
                  </div>
                )}
              </div>
            </ContextMenuTrigger>
            <ContextMenuContent className="w-56">
              <ContextMenuItem
                onSelect={() => {
                  setRenamingKey(null);
                  setCreating(true);
                }}
              >
                <FolderPlus className="mr-2 h-4 w-4" />
                New folder
                <ContextMenuShortcut>Ctrl+Shift+N</ContextMenuShortcut>
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => uploadRef.current?.click()}>
                <Upload className="mr-2 h-4 w-4" />
                Upload files…
              </ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuSub>
                <ContextMenuSubTrigger>
                  <LayoutGrid className="mr-2 h-4 w-4" />
                  View
                </ContextMenuSubTrigger>
                <ContextMenuSubContent>
                  <ContextMenuRadioGroup
                    value={viewMode}
                    onValueChange={(value) => setViewMode(value as ViewMode)}
                  >
                    <ContextMenuRadioItem value="grid">Grid</ContextMenuRadioItem>
                    <ContextMenuRadioItem value="list">List</ContextMenuRadioItem>
                    <ContextMenuRadioItem value="table">Details</ContextMenuRadioItem>
                  </ContextMenuRadioGroup>
                </ContextMenuSubContent>
              </ContextMenuSub>
              <ContextMenuSub>
                <ContextMenuSubTrigger>
                  <SortAsc className="mr-2 h-4 w-4" />
                  Sort by
                </ContextMenuSubTrigger>
                <ContextMenuSubContent>
                  <ContextMenuRadioGroup
                    value={filters.sortField}
                    onValueChange={(value) => updateFilters({ sortField: value as SortField })}
                  >
                    <ContextMenuRadioItem value="name">Name</ContextMenuRadioItem>
                    <ContextMenuRadioItem value="kind">Type</ContextMenuRadioItem>
                    <ContextMenuRadioItem value="size">Size</ContextMenuRadioItem>
                  </ContextMenuRadioGroup>
                  <ContextMenuSeparator />
                  <ContextMenuRadioGroup
                    value={filters.sortDirection}
                    onValueChange={(value) => updateFilters({ sortDirection: value as SortDirection })}
                  >
                    <ContextMenuRadioItem value="asc">Ascending</ContextMenuRadioItem>
                    <ContextMenuRadioItem value="desc">Descending</ContextMenuRadioItem>
                  </ContextMenuRadioGroup>
                </ContextMenuSubContent>
              </ContextMenuSub>
              <ContextMenuItem onSelect={() => void refetch()}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Refresh
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>

          <input
            ref={uploadRef}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              // Cleared, so picking the same file again still fires.
              event.target.value = "";
              if (files.length > 0) props.uploadFiles(files);
            }}
          />

          <div className="flex items-center justify-between gap-3 border-t border-border/70 px-4 py-2 text-xs text-muted-foreground">
            <span>
              {totalItems} item{totalItems === 1 ? "" : "s"}
              {selectedKeys.length > 0 ? ` · ${selectedKeys.length} selected` : ""}
            </span>
            {/* Every narrowing in force, each one clearable. The type filter
                also shows on its own column; the search has no column to show
                on, and a search typed into the page's action row can be
                collapsed into the burger — without this, a list hiding most of
                its rows would look like a list that just has few. */}
            <div className="flex min-w-0 items-center gap-1">
              {debouncedSearch ? (
                <ExplorerFilterChip
                  label={`“${debouncedSearch}”`}
                  onClear={() => setSearchInput("")}
                />
              ) : null}
              {filters.type !== "all" ? (
                <ExplorerFilterChip
                  label={
                    TYPE_FILTERS.find(({ value }) => value === filters.type)?.label ??
                    filters.type
                  }
                  onClear={() => updateFilters({ type: "all" })}
                />
              ) : null}
            </div>
          </div>
        </div>
      </div>
      {confirmationDialogs}
    </div>
  );
};

/**
 * The folder's page actions, for `PageLayout`'s action row. Each is a separate
 * child of that row so `PageActionBar` can plan them one by one — hence the
 * flat fragment rather than one wrapping div — and each says, through its
 * policy props, what it gives up when the row runs short.
 */
export const FolderExplorerActions = ({ folder, explorerState }: FolderActionsProps) => {
  const {
    searchInput,
    setSearchInput,
    debouncedSearch,
    viewMode,
    setViewMode,
    pagination,
    setPagination,
    data,
    totalCount,
    refetch,
    setCreating,
  } = explorerState;
  const { selection, bselection } = useSelection();

  return (
    <>
      {/* Search. Behind a glyph once the row is tight rather than gone: a
          filtered list with no visible filter is a puzzle. */}
      <PageAction.Slot
        priority={10}
        collapse="icon"
        icon={<Search className="h-4 w-4" />}
        label="Search"
      >
        <div className="relative w-44">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-8 w-full border-border/70 bg-background/80 pl-8"
          />
          {searchInput !== debouncedSearch && (
            <RefreshCw className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
          )}
        </div>
      </PageAction.Slot>

      {/* New folder: opens a row in the list with its name ready to type,
          as a file manager does — not a form. */}
      <PageAction.Slot alwaysShow collapse="icon">
        <ActionTrigger
          size="sm"
          aria-label={`New folder in ${folder.name}`}
          title="New folder (Ctrl+Shift+N)"
          className="border-border/70 bg-background/80"
          onClick={() => setCreating(true)}
        >
          <FolderPlus className="w-4 h-4" />
          <ActionLabel>New folder</ActionLabel>
        </ActionTrigger>
      </PageAction.Slot>

      {/* Selection Info: a readout, not an action — it goes rather than
          taking a row in the burger. */}
      {(selection.length > 0 || bselection.length > 0) && (
        <PageAction.Slot collapse="hide" priority={-10}>
          <Badge variant="secondary">{selection.length} selected</Badge>
          {bselection.length > 0 && <Badge variant="destructive">+{bselection.length}</Badge>}
        </PageAction.Slot>
      )}

      {/* View Mode Toggles: one control — a picker missing half its options
          is a trap — and already the width of three glyphs. */}
      <PageActionGroup
        priority={5}
        className="gap-0 rounded-lg border border-border/70 bg-background/80 p-1"
      >
        <PageAction
          variant={viewMode === "grid" ? "default" : "ghost"}
          size="sm"
          icon={<LayoutGrid className="w-4 h-4" />}
          menuLabel="Grid view"
          aria-label="Grid view"
          onClick={() => setViewMode("grid")}
        />
        <PageAction
          variant={viewMode === "list" ? "default" : "ghost"}
          size="sm"
          icon={<List className="w-4 h-4" />}
          menuLabel="List view"
          aria-label="List view"
          onClick={() => setViewMode("list")}
        />
        <PageAction
          variant={viewMode === "table" ? "default" : "ghost"}
          size="sm"
          icon={<Table className="w-4 h-4" />}
          menuLabel="Details view"
          aria-label="Details view"
          onClick={() => setViewMode("table")}
        />
      </PageActionGroup>

      {/* Refresh */}
      <PageAction
        priority={-5}
        variant="ghost"
        size="sm"
        icon={<RefreshCw className="w-4 h-4" />}
        menuLabel="Refresh"
        aria-label="Refresh"
        className="border border-transparent bg-background/80 hover:border-border/70"
        onClick={() => refetch?.()}
      />

      {/* Pagination: paging away from the first page and losing the way back
          is worse than a crowded row, so the pair stays together. */}
      <PageActionGroup priority={15}>
        <PageAction
          size="sm"
          icon={<ArrowLeft className="w-4 h-4" />}
          menuLabel="Previous page"
          aria-label="Previous page"
          className="border-border/70 bg-background/80"
          onClick={() =>
            setPagination({
              limit: pagination.limit,
              offset: Math.max(0, pagination.offset - pagination.limit),
            })
          }
          disabled={pagination.offset <= 0}
        />
        <PageAction
          size="sm"
          icon={<ArrowRight className="w-4 h-4" />}
          menuLabel="Next page"
          aria-label="Next page"
          className="border-border/70 bg-background/80"
          onClick={() =>
            setPagination({
              limit: pagination.limit,
              offset: pagination.offset + pagination.limit,
            })
          }
          disabled={
            totalCount !== undefined
              ? pagination.offset + pagination.limit >= totalCount
              : !!data?.children && data.children.length < pagination.limit
          }
        />
      </PageActionGroup>

      {/* The folder's own smart menu. `ModelPageLayout` renders this by default
          when a page passes no `pageActions`; this page does, so it has to
          carry it, or the folder itself would be the one thing on the page
          with no actions. */}
      <MikroFolder.ObjectButton alwaysShow object={folder} />
    </>
  );
};

/** The kinds each type filter asks the server for. */
const MATCHES_FILTER: Record<Exclude<FilterType, "all">, FolderChildKind[]> = {
  folders: [FolderChildKind.Folder],
  datasets: [FolderChildKind.ArrayDataset],
  tables: [FolderChildKind.TableDataset],
  files: [FolderChildKind.File],
};

const ORDER_FIELDS: Record<SortField, ChildrenOrderField> = {
  name: ChildrenOrderField.Name,
  kind: ChildrenOrderField.Kind,
  size: ChildrenOrderField.Size,
};

// Hook to manage folder explorer state
export const useFolderExplorer = (folder: FolderFragment) => {
  const [searchParams, setSearchParams] = useSearchParams();

  // Initialize all states from URL params or defaults
  const [searchInput, setSearchInput] = useState(
    searchParams.get('search') || ''
  );

  const [filters, setFilters] = useState<ExplorerFilters>({
    type: (searchParams.get('type') as FilterType) || 'all',
    sortField: (searchParams.get('sortField') as SortField) || 'name',
    sortDirection: (searchParams.get('sortDirection') as SortDirection) || 'asc',
  });

  // The inline "New folder" row: open while a name is being typed.
  const [creating, setCreating] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>(
    (searchParams.get('viewMode') as ViewMode) || 'table'
  );

  const [pagination, setPagination] = useState({
    limit: parseInt(searchParams.get('limit') || '30'),
    offset: parseInt(searchParams.get('offset') || '0'),
  });

  const debouncedSearch = useDebounce(searchInput, 300);

  // The type filter, the sort and the page are the server's: a page of tables
  // is a page of tables, and a sort covers the whole folder, not one page.
  const { data, loading, error, refetch } = useChildrenQuery({
    variables: {
      id: folder.id,
      pagination: pagination,
      filters: {
        search: debouncedSearch || undefined,
        kinds: filters.type === 'all' ? undefined : MATCHES_FILTER[filters.type],
      },
      order: {
        field: ORDER_FIELDS[filters.sortField],
        direction: filters.sortDirection === 'asc' ? ChildrenOrderDirection.Asc : ChildrenOrderDirection.Desc,
      },
    },
    notifyOnNetworkStatusChange: true,
    fetchPolicy: 'cache-and-network',
    errorPolicy: 'all',
  });
  // What the folder holds with this search, in total and per kind: the type
  // filter's counts and where the pager ends.
  const { data: countData, refetch: refetchCounts } = useChildrenCountsQuery({
    variables: { id: folder.id, filters: { search: debouncedSearch || undefined } },
    fetchPolicy: 'cache-and-network',
  });

  // Sync state to URL parameters
  useEffect(() => {
    const newParams = new URLSearchParams();

    if (searchInput) newParams.set('search', searchInput);
    if (filters.type !== 'all') newParams.set('type', filters.type);
    if (filters.sortField !== 'name') newParams.set('sortField', filters.sortField);
    if (filters.sortDirection !== 'asc') newParams.set('sortDirection', filters.sortDirection);
    if (viewMode !== 'table') newParams.set('viewMode', viewMode);
    if (pagination.limit !== 30) newParams.set('limit', pagination.limit.toString());
    if (pagination.offset !== 0) newParams.set('offset', pagination.offset.toString());

    setSearchParams(newParams, { replace: true });
  }, [searchInput, filters, viewMode, pagination, setSearchParams]);

  const children = data?.children;
  // The page as the server filtered and ordered it, less the kinds the explorer
  // does not draw (the legacy `Image`).
  const filteredAndSortedData = useMemo(
    () => (children ?? []).filter(isRenderable),
    [children],
  );

  const setSearchInputValue = useCallback((value: string) => {
    setSearchInput(value);
    setPagination((previous) =>
      previous.offset === 0 ? previous : { ...previous, offset: 0 },
    );
  }, []);

  const updateFilters = useCallback((updates: Partial<ExplorerFilters>) => {
    setFilters(prev => ({ ...prev, ...updates }));
    // Reset pagination when filters change
    setPagination({ limit: 30, offset: 0 });
  }, []);

  const counts = countData?.childrenCounts;
  /** How many of a type the whole folder holds with this search (`childrenCounts`). */
  const getTypeCount = (type: FilterType) => {
    if (!counts) return 0;
    if (type === "all") return counts.total;
    const kinds = MATCHES_FILTER[type];
    return counts.kinds.filter((entry) => kinds.includes(entry.kind)).reduce((sum, entry) => sum + entry.count, 0);
  };
  /** Everything the current filter pages through. */
  const totalCount = counts ? getTypeCount(filters.type) : undefined;

  return {
    // State
    searchInput,
    filters,
    viewMode,
    pagination,
    debouncedSearch,
    data,
    loading,
    error,
    filteredAndSortedData,

    creating,

    // Actions
    setCreating,
    setSearchInput: setSearchInputValue,
    setFilters,
    setViewMode,
    setPagination,
    updateFilters,
    getTypeCount,
    totalCount,
    refetch: () => Promise.all([refetch(), refetchCounts()]),
  };
};
