import { reportError } from "@/core/notify";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuLabel, ContextMenuSeparator, ContextMenuTrigger } from "@/core/ui/context-menu";
import { DayCalendar, dayLabel } from "@/core/ui/date-picker";
import { Popover, PopoverAnchor, PopoverContent } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import { EyeOff, History, Pencil } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { ParameterType, type ParameterFragment, useGetEntityAttributeHistoryLazyQuery, useUpdateEntityMutation } from "../../api/graphql";
import { parameterValues, rawValues, type RawValue } from "../../forms/entity/parameterFields";
import { When } from "../knowledge/parts";
import { type AttributeSave, cellVersions } from "./cellVersions";
import { attributeText } from "./parameterKeys";

export type CellEntity = { id: string; name: string; attributes: unknown; withheldAttributes: readonly string[] };

const valueOf = (entity: CellEntity, key: string) => ((entity.attributes ?? {}) as Record<string, unknown>)[key] ?? null;

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const INPUT = "h-6 w-full min-w-24 rounded border border-primary/60 bg-background px-1.5 text-sm outline-none ring-2 ring-primary/20";

/** One input in place of the value: Enter or leaving saves, Escape gives up. */
const CellEditor = ({ spec, value, onDone }: { spec: ParameterFragment; value: unknown; onDone: (raw: RawValue | null) => void }) => {
  const [raw, setRaw] = useState<RawValue>(rawValues([spec], { [spec.key]: value })[0]);
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Enter") onDone(raw);
    if (event.key === "Escape") onDone(null);
    // A cell is inside rows and pages that bind keys of their own.
    event.stopPropagation();
  };
  if (spec.type === ParameterType.Bool || spec.type === ParameterType.Choice) {
    const options = spec.type === ParameterType.Bool ? [["true", "yes"], ["false", "no"]] : (spec.choices ?? []).map((choice) => [choice.value, choice.label?.trim() || choice.value]);
    return (
      <select
        autoFocus
        className={INPUT}
        value={raw === undefined ? "" : String(raw)}
        onKeyDown={keys}
        onBlur={() => onDone(null)}
        onChange={(event) => {
          const next = event.target.value;
          onDone(next === "" ? undefined : spec.type === ParameterType.Bool ? next === "true" : next);
        }}
      >
        <option value="">—</option>
        {options.map(([option, label]) => (
          <option key={option} value={option}>
            {label}
          </option>
        ))}
      </select>
    );
  }
  if (spec.type === ParameterType.Date) {
    // The month opens on the cell: a picked day (or Clear) saves, closing it gives up.
    return (
      <Popover open onOpenChange={(open) => !open && onDone(null)}>
        <PopoverAnchor asChild>
          <div className={cn(INPUT, "flex items-center")}>{dayLabel(typeof raw === "string" ? raw : undefined) ?? "—"}</div>
        </PopoverAnchor>
        <PopoverContent className="w-auto p-0 pb-2" align="start" onKeyDown={(event) => event.stopPropagation()}>
          <DayCalendar value={typeof raw === "string" ? raw : undefined} onPick={(day) => onDone(day ?? "")} />
        </PopoverContent>
      </Popover>
    );
  }
  const numeric = spec.type === ParameterType.Int || spec.type === ParameterType.Float;
  return (
    <input
      autoFocus
      className={cn(INPUT, numeric && "font-mono tabular-nums")}
      type={numeric ? "number" : "text"}
      step={spec.type === ParameterType.Int ? 1 : "any"}
      value={raw === undefined ? "" : String(raw)}
      onChange={(event) => setRaw(event.target.value)}
      onKeyDown={keys}
      onBlur={() => onDone(raw)}
      onFocus={(event) => event.target.select()}
      aria-label={spec.key}
    />
  );
};

const Shown = ({ spec, value }: { spec: ParameterFragment; value: unknown }) => {
  // Kinds by id: each shows as its kind.
  if (spec.type === ParameterType.Kinds && Array.isArray(value) && value.length)
    return (
      <span className="flex flex-wrap gap-x-2">
        {value.map((id) => (
          <StructureDisplay key={String(id)} identifier="@mikro/entitykind" id={String(id)} variant="inline" />
        ))}
      </span>
    );
  const text = attributeText({ type: spec.type, unit: spec.unit }, value);
  return text ? <>{text}</> : <span className="text-muted-foreground">—</span>;
};

/**
 * One attribute of one entity, as a table or grid cell. Double-click to set
 * it in place. Right-click for the values it held before: its saves are read
 * only then (or handed in, where the page has them), and hovering one shows
 * it in the cell, choosing it sets it again. A value kept from a blind member
 * shows as hidden and does neither.
 */
export const AttributeCell = ({ entity, spec, history }: { entity: CellEntity; spec: ParameterFragment; history?: readonly AttributeSave[] }) => {
  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState<{ value: unknown } | null>(null);
  const [saving, setSaving] = useState<{ value: unknown } | null>(null);
  const [update] = useUpdateEntityMutation();
  const [loadHistory, { data, loading, error }] = useGetEntityAttributeHistoryLazyQuery({ fetchPolicy: "network-only" });

  if (entity.withheldAttributes.includes(spec.key)) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title="Kept from you while you are blind">
        <EyeOff className="size-3" /> hidden
      </span>
    );
  }

  const current = valueOf(entity, spec.key);
  // Kinds are picked, peaks and stains are several numbers: set in the entity's dialog, not in a cell.
  const inline = spec.type !== ParameterType.Kinds && spec.type !== ParameterType.Peaks && spec.type !== ParameterType.Stain;
  const set = async (value: unknown) => {
    if (same(value, current)) return;
    setSaving({ value });
    try {
      // Merged on the server: only this key changes, null removes it.
      await update({ variables: { input: { id: entity.id, attributes: { [spec.key]: value ?? null } } } });
    } catch (e) {
      reportError(e, `Couldn't set ${spec.key} of ${entity.name}`);
    }
    setSaving(null);
  };
  const finish = (raw: RawValue | null) => {
    setEditing(false);
    if (raw === null) return;
    try {
      void set(parameterValues([spec], [raw])[spec.key] ?? null);
    } catch (e) {
      reportError(e, `Couldn't set ${spec.key} of ${entity.name}`);
    }
  };

  const saves = history ?? data?.entity.attributeHistory;
  const versions = saves ? cellVersions(saves, spec.key) : [];
  // The newest version is what the cell holds; the rest are what it held.
  const earlier = versions.length > 0 && same(versions[0].value, current) ? versions.slice(1) : versions;

  if (editing && inline) return <CellEditor spec={spec} value={current} onDone={finish} />;
  return (
    <ContextMenu
      onOpenChange={(open) => {
        if (open && !history) void loadHistory({ variables: { id: entity.id } });
        if (!open) setPreview(null);
      }}
    >
      <ContextMenuTrigger asChild>
        <div
          className={cn(
            "-mx-1 cursor-cell rounded px-1 py-0.5 hover:bg-muted/60",
            preview && "bg-amber-500/15 italic ring-1 ring-amber-500/40",
            saving && "opacity-60",
          )}
          onDoubleClick={() => inline && setEditing(true)}
          title={inline ? "Double-click to change, right-click for earlier values" : "Right-click for earlier values"}
        >
          <Shown spec={spec} value={preview ? preview.value : saving ? saving.value : current} />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-64">
        {inline && (
          <>
            <ContextMenuItem onFocus={() => setPreview(null)} onSelect={() => setEditing(true)}>
              <Pencil className="size-3.5" /> Change {spec.key}
            </ContextMenuItem>
            <ContextMenuSeparator />
          </>
        )}
        <ContextMenuLabel className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
          <History className="size-3.5" /> Earlier values
        </ContextMenuLabel>
        {!saves ? (
          <div className="px-2 py-1.5 text-xs text-muted-foreground">{error ? "Couldn't load its history." : loading ? "Loading…" : null}</div>
        ) : earlier.length === 0 ? (
          <div className="px-2 py-1.5 text-xs text-muted-foreground">It has held no other value.</div>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            {earlier.map((version, index) => (
              <ContextMenuItem
                key={`${version.since}:${index}`}
                className="group flex-col items-start gap-0.5"
                onFocus={() => setPreview({ value: version.value })}
                onPointerLeave={() => setPreview(null)}
                onSelect={() => void set(version.value)}
              >
                <span className="text-sm">
                  <Shown spec={spec} value={version.value} />
                </span>
                {/* Who set it and when: only for the one under the pointer, the list stays a list of values. */}
                <span className="hidden items-center gap-1 text-[0.65rem] text-muted-foreground group-data-[highlighted]:flex">
                  set <When at={version.since} time />
                  {version.by && (
                    <>
                      by <StructureDisplay identifier="@lok/user" id={version.by} variant="inline" />
                    </>
                  )}
                </span>
              </ContextMenuItem>
            ))}
          </div>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
};
