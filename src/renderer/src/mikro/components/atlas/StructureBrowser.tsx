import { Input } from "@/core/ui/input";
import { cn } from "@/core/util/utils";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import type { Structure, StructureTree } from "./structureTree";
import { type StructureTableRef, useStructureTree } from "./useStructureTree";

export type StructureRow = Structure;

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
  structure: Structure;
  depth: number;
  open?: boolean;
  onToggle?: () => void;
  selected?: number;
  onSelect: (structure: Structure) => void;
}) => (
  <div
    className={cn(
      "group flex items-center gap-1 rounded px-1 py-0.5 text-sm hover:bg-muted/60",
      selected === structure.index && "bg-primary/15 hover:bg-primary/20",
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

const Node = ({
  tree,
  structure,
  depth,
  selected,
  onSelect,
}: {
  tree: StructureTree;
  structure: Structure;
  depth: number;
  selected?: number;
  onSelect: (s: Structure) => void;
}) => {
  const [open, setOpen] = useState(depth === 0);
  const children = tree.childrenOf(structure.index);
  return (
    <>
      <Row
        structure={structure}
        depth={depth}
        open={open}
        onToggle={children.length === 0 ? undefined : () => setOpen(!open)}
        selected={selected}
        onSelect={onSelect}
      />
      {open &&
        children.map((child) => (
          <Node key={child.index} tree={tree} structure={child} depth={depth + 1} selected={selected} onSelect={onSelect} />
        ))}
    </>
  );
};

/** Exact acronym first, then acronyms starting with the term, then names containing it. */
const search = (tree: StructureTree, term: string) => {
  const t = term.toLowerCase();
  const rank = (s: Structure) => {
    const acronym = s.acronym.toLowerCase();
    if (acronym === t) return 0;
    if (acronym.startsWith(t)) return 1;
    return acronym.includes(t) || s.name.toLowerCase().includes(t) ? 2 : 3;
  };
  return [...tree.byIndex.values()]
    .map((s) => [rank(s), s] as const)
    .filter(([r]) => r < 3)
    .sort((a, b) => a[0] - b[0] || a[1].index - b[1].index)
    .slice(0, 100)
    .map(([, s]) => s);
};

/** An atlas's structures, read from its structure table: its tree, or a flat list while searching. */
export const StructureBrowser = ({
  table,
  selected,
  onSelect,
  className,
}: {
  table: StructureTableRef;
  selected?: number;
  onSelect: (structure: Structure) => void;
  className?: string;
}) => {
  const [term, setTerm] = useState("");
  const { tree, loading, error } = useStructureTree(table);
  const found = useMemo(() => (tree && term.trim() ? search(tree, term.trim()) : null), [tree, term]);
  return (
    <div className={cn("flex min-h-0 flex-col gap-2", className)}>
      <Input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Search structures (CA1, thalamus…)" className="h-8" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!table && <p className="p-2 text-xs text-muted-foreground">A template: no structures.</p>}
        {table && !tree && (
          <p className="p-2 text-xs text-muted-foreground">{loading ? "Loading…" : `Could not read the structure table: ${String(error)}`}</p>
        )}
        {found?.length === 0 && <p className="p-2 text-xs text-muted-foreground">Nothing matches “{term.trim()}”.</p>}
        {tree &&
          (found
            ? found.map((s) => <Row key={s.index} structure={s} depth={0} selected={selected} onSelect={onSelect} />)
            : tree.roots.map((s) => <Node key={s.index} tree={tree} structure={s} depth={0} selected={selected} onSelect={onSelect} />))}
      </div>
    </div>
  );
};
