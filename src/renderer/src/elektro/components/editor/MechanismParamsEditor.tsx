import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Plus, Trash2 } from "lucide-react";
import { EditableMechanismParam } from "../../lib/modelSerialization";
import { QuantityInput } from "@arkitektio/bsx/ports/forms/QuantityInput";
import { useMechanismCatalog, usePinnedParameters } from "./MechanismCatalog";
import { MechanismSelect, ParamSelect, unitProps } from "./ParamFields";
import { TrainableToggle } from "./Trainable";

const MechanismParamRow = ({
  param,
  onChange,
  onRemove,
}: {
  param: EditableMechanismParam;
  onChange: (update: Partial<EditableMechanismParam>) => void;
  onRemove: () => void;
}) => {
  const { pins } = useMechanismCatalog();
  const parameters = usePinnedParameters(param.mechanism);
  const declared = parameters?.find((p) => p.name === param.param);
  return (
    <div className="space-y-1.5 rounded border p-2">
      <div className="flex items-center gap-1">
        <div className="grid flex-1 grid-cols-2 gap-1.5">
          <MechanismSelect
            value={param.mechanism}
            names={pins.map((p) => p.name)}
            onChange={(mechanism) => onChange({ mechanism, param: "" })}
          />
          <ParamSelect
            value={param.param}
            parameters={parameters}
            onChange={(name) => {
              const next = parameters?.find((p) => p.name === name);
              // A fresh pick starts at the parameter's default, in its unit.
              onChange({ param: name, ...(next && !param.value ? { value: `${next.default} ${next.unit}` } : {}) });
            }}
          />
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 w-7 flex-none p-0 text-muted-foreground"
          title="Remove parameter"
          onClick={onRemove}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
      <QuantityInput value={param.value} onChange={(value) => onChange({ value })} {...unitProps(declared)} />
      <TrainableToggle
        bounds={param.trainable ? (param.bounds ?? null) : null}
        quantity={unitProps(declared)}
        onChange={(bounds) => onChange({ trainable: bounds != null, bounds })}
      />
      <Input
        className="h-7"
        placeholder="description (optional)"
        value={param.description ?? ""}
        onChange={(e) => onChange({ description: e.target.value || null })}
      />
    </div>
  );
};

/** The model-wide `mechanismParams`: one value for every instance of a pinned mechanism. */
export const MechanismParamsEditor = ({
  value,
  onChange,
}: {
  value: EditableMechanismParam[];
  onChange: (params: EditableMechanismParam[]) => void;
}) => {
  const { pins } = useMechanismCatalog();
  const patch = (index: number, update: Partial<EditableMechanismParam>) =>
    onChange(value.map((p, i) => (i === index ? { ...p, ...update } : p)));

  return (
    <div className="space-y-2">
      {value.length === 0 && <p className="text-[11px] text-muted-foreground">No mechanism parameters.</p>}
      {value.map((p, i) => (
        <MechanismParamRow
          key={i}
          param={p}
          onChange={(update) => patch(i, update)}
          onRemove={() => onChange(value.filter((_, j) => j !== i))}
        />
      ))}
      <Button
        size="sm"
        variant="outline"
        className="w-full"
        disabled={pins.length === 0}
        onClick={() =>
          onChange([...value, {
              mechanism: pins[0]?.name ?? "",
              param: "",
              value: "",
              description: null,
              trainable: false,
              bounds: null,
            }])
        }
      >
        <Plus className="mr-2 h-3 w-3" />
        Add mechanism parameter
      </Button>
    </div>
  );
};
