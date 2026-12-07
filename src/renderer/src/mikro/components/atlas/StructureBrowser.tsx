import { Input } from "@/core/ui/input";
import { cn } from "@/core/util/utils";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { type ListAtlasStructureFragment, useGetAtlasStructuresQuery } from "../../api/graphql";

/** Allen nodes have at most a few dozen children; one page holds them. */
const PAGE = { limit: 1000 };

export type StructureRow = ListAtlasStructureFragment;

export const StructureSwatch = ({ color, className }: { color?: string | null; className?: string }) => (
  <span className={cn("inline-block size-2.5 shrink-0 rounded-sm border border-border/60", className)} style={{ background: color ?? "transparent" }} />
);

const Row = ({
  structure,
  depth,
  open,
  onToggle,
  selected,
  onSelect,
}: {
  structure: StructureRow;
  depth: number;
  open?: boolean;
  onToggle?: () => void;
  selected?: string;
  onSelect: (structure: StructureRow) => void;
}) => (
  <div
    className={cn(
      "group flex items-center gap-1 rounded px-1 py-0.5 text-sm hover:bg-muted/60",
      selected === structure.id && "bg-primary/15 hover:bg-primary/20",
    )}
    style={{ paddingLeft: `${depth * 0.9 + 0.25}rem` }}
  >
    {onToggle ? (
      <button type="button" className="text-muted-foreground" onClick={onToggle} aria-label={open ? "Collapse" : "Expand"}>
        {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
      </button>
    ) : (
      <span className="w-3.5" />
    )}
    <button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 text-left" onClick={() => onSelect(structure)}>
      <StructureSwatch color={structure.color} />
      <span className="shrink-0 font-mono text-xs text-muted-foreground">{structure.acronym}</span>
      <span className="truncate">{structure.name}</span>
    </button>
  </div>
);

/** One node; its children are fetched when it opens. */
const Node = ({ structure, depth, selected, onSelect }: { structure: StructureRow; depth: number; selected?: string; onSelect: (s: StructureRow) => void }) => {
  const [open, setOpen] = useState(depth === 0);
  const { data } = useGetAtlasStructuresQuery({ variables: { filters: { parent: structure.id }, pagination: PAGE }, skip: !open });
  const children = data?.atlasStructures;
  const leaf = open && children?.length === 0;
  return (
    <>
      <Row
        structure={structure}
        depth={depth}
        open={open}
        onToggle={leaf ? undefined : () => setOpen(!open)}
        selected={selected}
        onSelect={onSelect}
      />
      {open && children?.map((child) => <Node key={child.id} structure={child} depth={depth + 1} selected={selected} onSelect={onSelect} />)}
    </>
  );
};

/** Exact acronym first, then acronyms starting with the term, then the rest. */
const ranked = (rows: readonly StructureRow[] | undefined, term: string) => {
  const t = term.toLowerCase();
  const rank = (row: StructureRow) => (row.acronym.toLowerCase() === t ? 0 : row.acronym.toLowerCase().startsWith(t) ? 1 : 2);
  return rows && [...rows].sort((a, b) => rank(a) - rank(b));
};

/** An atlas's structures: its tree, or a flat list while searching by acronym or name. */
export const StructureBrowser = ({
  atlas,
  selected,
  onSelect,
  className,
}: {
  atlas: string;
  selected?: string;
  onSelect: (structure: StructureRow) => void;
  className?: string;
}) => {
  const [search, setSearch] = useState("");
  const term = search.trim();
  const { data, loading } = useGetAtlasStructuresQuery({
    variables: { filters: term ? { atlas, search: term } : { atlas, roots: true }, pagination: term ? { limit: 100 } : PAGE },
  });
  const rows = term ? ranked(data?.atlasStructures, term) : data?.atlasStructures;
  return (
    <div className={cn("flex min-h-0 flex-col gap-2", className)}>
      <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search structures (CA1, thalamus…)" className="h-8" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!rows && <p className="p-2 text-xs text-muted-foreground">{loading ? "Loading…" : "No structures."}</p>}
        {rows?.length === 0 && <p className="p-2 text-xs text-muted-foreground">Nothing matches “{term}”.</p>}
        {term
          ? rows?.map((structure) => <Row key={structure.id} structure={structure} depth={0} selected={selected} onSelect={onSelect} />)
          : rows?.map((structure) => <Node key={structure.id} structure={structure} depth={0} selected={selected} onSelect={onSelect} />)}
      </div>
    </div>
  );
};
