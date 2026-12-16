import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { useImplementationSlotParamsQuery, usePickableSlotsQuery } from "@/rekuest/api/graphql";
import type { ResolvedDependencyInput } from "@arkitektio/bsx/ports/dependencies/tree";
import { useEffect } from "react";

/** The first of `holds` bound in `pins`: the thing a slot param must fit. */
const boundThing = (holds: readonly string[], pins?: readonly ResolvedDependencyInput[]) => {
  for (const key of holds) {
    const agent = pins?.find((pin) => pin.key === key)?.mappedAgents[0]?.agent;
    if (agent) return { key, agent };
  }
  return undefined;
};

/** The slots picked for an implementation's slot params, by key. */
export type SlotBindings = Record<string, string>;

/** As the assign and the dry run take them. */
export const toSlotBindings = (picked: SlotBindings) =>
  Object.entries(picked).map(([key, slot]) => ({ key, slot }));

const SlotPicker = ({
  param,
  thing,
  value,
  onChange,
  unmet,
}: {
  param: { key: string; extent?: readonly number[] | null };
  /** The thing bound to go there (its agent): only slots it fits are offered. */
  thing?: { key: string; agent: string };
  value?: string;
  onChange: (slot: string) => void;
  unmet?: string;
}) => {
  const { data } = usePickableSlotsQuery({
    variables: thing ? { thing: thing.agent } : { footprint: param.extent ? [...param.extent] : null },
  });
  const slots = data?.slots ?? [];
  return (
    <div className="flex flex-col gap-1">
      <div className="text-sm font-medium">
        {param.key}
        {thing && <span className="ml-1 text-xs text-muted-foreground">fits {thing.key}</span>}
      </div>
      <Select value={value ?? ""} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue placeholder="Pick a slot" />
        </SelectTrigger>
        <SelectContent>
          {slots.map((slot) => (
            <SelectItem key={slot.id} value={slot.id}>
              {slot.agent ? `${slot.agent.name} · ${slot.name}` : `${slot.space?.reference ?? "room"} · ${slot.name}`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {slots.length === 0 && data && (
        <p className="text-xs text-muted-foreground">
          No slot {thing ? `fits ${thing.key}` : "exists"} yet: add one on the Things page.
        </p>
      )}
      {unmet && value && <p className="text-xs text-destructive">{unmet}</p>}
    </div>
  );
};

/**
 * The slots a workflow asks a person to pick (its `Slot` parameters): never picked for
 * them, even when one fits. Kept apart from the form's ports. Reports which are still
 * unpicked, so the form can say why it cannot start.
 */
export const SlotParams = ({
  implementation,
  value,
  onChange,
  issues,
  onMissing,
  pins,
}: {
  implementation?: string | null;
  /** The form's bound dependencies: what goes in each slot. */
  pins?: readonly ResolvedDependencyInput[];
  value: SlotBindings;
  onChange: (next: SlotBindings) => void;
  /** What the dry run says of each, by key. */
  issues?: readonly { key: string; unmet: string }[];
  onMissing: (missing: string[]) => void;
}) => {
  const { data } = useImplementationSlotParamsQuery({
    variables: { id: implementation ?? "" },
    skip: !implementation,
  });
  const params = data?.implementation.slotParams ?? [];
  const missing = params.filter((param) => !value[param.key]).map((param) => param.key);
  const key = missing.join(",");

  useEffect(() => {
    onMissing(key ? key.split(",") : []);
    // `onMissing` is the form's setter; what it is told is decided by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (params.length === 0) return null;
  return (
    <div className="flex flex-col gap-3 rounded-md border p-3">
      <div className="text-xs text-muted-foreground">Where in your lab</div>
      {params.map((param) => (
        <SlotPicker
          key={param.key}
          param={param}
          thing={boundThing(param.holds, pins)}
          value={value[param.key]}
          onChange={(slot) => onChange({ ...value, [param.key]: slot })}
          unmet={issues?.find((issue) => issue.key === param.key)?.unmet}
        />
      ))}
    </div>
  );
};
