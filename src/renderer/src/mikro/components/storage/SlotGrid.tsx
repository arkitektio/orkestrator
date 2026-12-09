import { MikroEntity, MikroStorage } from "@/core/linkers";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/core/ui/dropdown-menu";
import { cn } from "@/core/util/utils";
import { PackagePlus, Plus, Refrigerator } from "lucide-react";
import { useState } from "react";
import type { DetailStorageFragment, StorageSlotFragment } from "../../api/graphql";
import { axisLabels, fillText } from "./storageFacts";

type SlotState = DetailStorageFragment["slots"][number];

/** What a slot is sent as: its indices. */
export type SlotRef = { row: number; column: number; level?: number | null };

export const slotRefOf = (slot: StorageSlotFragment): SlotRef => ({ row: slot.row, column: slot.column, level: slot.level ?? undefined });

const sameSlot = (a: SlotRef | null | undefined, b: SlotRef) => !!a && a.row === b.row && a.column === b.column && (a.level ?? 0) === (b.level ?? 0);

/**
 * A storage's slots as its grid, row and column labels at the edges, one
 * level at a time. Browsing (`onEmpty`), what sits in a slot opens on a click
 * and has its menu on right-click, an empty slot offers to fill it. Picking
 * (`onPick`), only empty slots can be chosen; `picked` is the chosen one.
 */
export const SlotGrid = ({
  storage,
  onEmpty,
  onPick,
  picked,
}: {
  storage: Pick<DetailStorageFragment, "layout" | "slots">;
  /** Browsing: an empty slot was asked to hold something: an entity, or another storage. */
  onEmpty?: (slot: StorageSlotFragment, what: "entity" | "storage") => void;
  /** Picking: an empty slot was chosen. */
  onPick?: (slot: StorageSlotFragment) => void;
  picked?: SlotRef | null;
}) => {
  const layout = storage.layout;
  const [level, setLevel] = useState(picked?.level ?? 0);
  if (!layout) return null;
  const levels = layout.levels ?? 1;
  const edges = axisLabels(layout);
  const at = new Map<string, SlotState>();
  for (const state of storage.slots) {
    if ((state.slot.level ?? 0) === level) at.set(`${state.slot.row}:${state.slot.column}`, state);
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {levels > 1 && (
        <div role="tablist" aria-label="Level" className="flex flex-wrap gap-1">
          {Array.from({ length: levels }, (_, index) => (
            <button
              key={index}
              type="button"
              role="tab"
              aria-selected={index === level}
              onClick={() => setLevel(index)}
              className={cn("rounded-md border px-2 py-0.5 text-xs", index === level ? "border-primary bg-primary/10 font-medium" : "border-border text-muted-foreground hover:bg-muted")}
            >
              Level {index + 1}
            </button>
          ))}
        </div>
      )}
      <div className="overflow-x-auto">
        <div className="grid w-max min-w-full gap-1" style={{ gridTemplateColumns: `1.5rem repeat(${layout.columns}, minmax(3.75rem, 1fr))` }}>
          <span />
          {edges.columns.map((label) => (
            <span key={label} className="text-center text-[0.7rem] text-muted-foreground">
              {label}
            </span>
          ))}
          {edges.rows.map((rowLabel, row) => (
            <Row key={rowLabel} label={rowLabel}>
              {edges.columns.map((_, column) => {
                const state = at.get(`${row}:${column}`);
                if (!state) return <span key={column} />;
                return <Cell key={column} state={state} onEmpty={onEmpty} onPick={onPick} picked={sameSlot(picked, slotRefOf(state.slot))} />;
              })}
            </Row>
          ))}
        </div>
      </div>
    </div>
  );
};

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <>
    <span className="flex items-center justify-center text-[0.7rem] text-muted-foreground">{label}</span>
    {children}
  </>
);

const CELL = "relative flex aspect-square min-w-0 flex-col justify-between overflow-hidden rounded-md border p-1 text-left text-[0.7rem] leading-tight";

const SlotLabel = ({ label }: { label: string }) => <span className="font-mono text-[0.6rem] text-muted-foreground">{label}</span>;

const Cell = ({
  state,
  onEmpty,
  onPick,
  picked,
}: {
  state: SlotState;
  onEmpty?: (slot: StorageSlotFragment, what: "entity" | "storage") => void;
  onPick?: (slot: StorageSlotFragment) => void;
  picked: boolean;
}) => {
  const { slot, placement, storage } = state;

  if (placement) {
    const entity = placement.entity;
    return (
      <MikroEntity.Smart object={entity}>
        <MikroEntity.DetailLink
          object={entity}
          title={`${slot.label}: ${entity.name} (${entity.kind.label})`}
          className={cn(CELL, "border-primary/30 bg-primary/10 hover:bg-primary/20", onPick && "pointer-events-none opacity-50")}
        >
          <SlotLabel label={slot.label} />
          <span className="line-clamp-2 break-words font-medium">{entity.name}</span>
        </MikroEntity.DetailLink>
      </MikroEntity.Smart>
    );
  }

  if (storage) {
    return (
      <MikroStorage.Smart object={storage}>
        <MikroStorage.DetailLink
          object={storage}
          title={`${slot.label}: ${storage.name}`}
          className={cn(CELL, "border-border bg-muted/60 hover:bg-muted", onPick && "pointer-events-none opacity-50")}
        >
          <span className="flex items-center justify-between">
            <SlotLabel label={slot.label} />
            <Refrigerator className="size-3 text-muted-foreground" />
          </span>
          <span className="line-clamp-1 break-words font-medium">{storage.name}</span>
          <span className="text-[0.6rem] text-muted-foreground">{fillText(storage)}</span>
        </MikroStorage.DetailLink>
      </MikroStorage.Smart>
    );
  }

  if (onPick) {
    return (
      <button
        type="button"
        aria-pressed={picked}
        title={`Put it in ${slot.label}`}
        onClick={() => onPick(slot)}
        className={cn(CELL, "border-dashed", picked ? "border-primary bg-primary/15 ring-2 ring-primary/30" : "border-border hover:border-primary/50 hover:bg-primary/5")}
      >
        <SlotLabel label={slot.label} />
      </button>
    );
  }

  if (!onEmpty) {
    return (
      <span className={cn(CELL, "border-dashed border-border/60")}>
        <SlotLabel label={slot.label} />
      </span>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" title={`${slot.label} is empty`} className={cn(CELL, "group border-dashed border-border/60 hover:border-primary/50 hover:bg-primary/5")}>
          <SlotLabel label={slot.label} />
          <Plus className="size-3.5 self-center text-muted-foreground opacity-0 group-hover:opacity-100" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={() => onEmpty(slot, "entity")}>
          <PackagePlus className="size-4" /> Put something in {slot.label}…
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onEmpty(slot, "storage")}>
          <Refrigerator className="size-4" /> Put a storage in {slot.label}…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
