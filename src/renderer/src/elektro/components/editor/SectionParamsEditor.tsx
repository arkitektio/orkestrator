import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Plus, Trash2 } from "lucide-react";
import { DistributionKind } from "../../api/graphql";
import { EditableSectionParam } from "../../lib/modelSerialization";
import { QuantityInput } from "@arkitektio/bsx/ports/forms/QuantityInput";
import { usePinnedParameters } from "./MechanismCatalog";
import { MechanismSelect, ParamSelect, unitProps } from "./ParamFields";
import { TrainableToggle } from "./Trainable";

const emptyParam = (mechanism: string): EditableSectionParam => ({
  mechanism,
  param: "",
  description: null,
  distribution: { kind: DistributionKind.Uniform, value: "" },
  trainable: false,
  bounds: null,
});

/** A non-uniform distribution, said in one line (edited elsewhere). */
const distributionText = (d: EditableSectionParam["distribution"]) =>
  d.kind === DistributionKind.Linear
    ? `linear ${d.proximalValue ?? "?"} → ${d.distalValue ?? "?"}`
    : `expression ${d.expression ?? "?"}`;

const SectionParamRow = ({
  param,
  mechanisms,
  onChange,
  onRemove,
}: {
  param: EditableSectionParam;
  mechanisms: string[];
  onChange: (update: Partial<EditableSectionParam>) => void;
  onRemove: () => void;
}) => {
  const parameters = usePinnedParameters(param.mechanism);
  const declared = parameters?.find((p) => p.name === param.param);
  const uniform = param.distribution.kind === DistributionKind.Uniform;
  const expression = param.distribution.kind === DistributionKind.Expression;

  return (
    <div className="space-y-1.5 rounded border p-2">
      <div className="flex items-center gap-1">
        <div className="grid flex-1 grid-cols-2 gap-1.5">
          <MechanismSelect
            value={param.mechanism}
            names={mechanisms}
            onChange={(mechanism) => onChange({ mechanism, param: "" })}
          />
          <ParamSelect value={param.param} parameters={parameters} onChange={(p) => onChange({ param: p })} />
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
      {uniform ? (
        <QuantityInput
          value={param.distribution.value}
          onChange={(value) => onChange({ distribution: { ...param.distribution, value } })}
          {...unitProps(declared)}
        />
      ) : (
        <p className="font-mono text-[11px] text-muted-foreground">{distributionText(param.distribution)}</p>
      )}
      <TrainableToggle
        bounds={param.trainable ? (param.bounds ?? null) : null}
        quantity={unitProps(declared)}
        disabled={expression}
        note={expression ? "not an expression" : uniform ? undefined : "each end, same bounds"}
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

/**
 * A compartment's `sectionParams`: a parameter of one of its mechanisms, its
 * value in that parameter's unit, and whether a fit may change it within bounds
 * (a linear one: both ends; an expression: never). Non-uniform values round-trip as read.
 */
export const SectionParamsEditor = ({
  value,
  mechanisms,
  onChange,
}: {
  value: EditableSectionParam[];
  /** The compartment's mechanisms: the choices for a row's mechanism. */
  mechanisms: string[];
  onChange: (params: EditableSectionParam[]) => void;
}) => {
  const patch = (index: number, update: Partial<EditableSectionParam>) =>
    onChange(value.map((p, i) => (i === index ? { ...p, ...update } : p)));

  return (
    <div className="space-y-2">
      {value.length === 0 && (
        <p className="text-[11px] text-muted-foreground">No section parameters.</p>
      )}
      {value.map((p, i) => (
        <SectionParamRow
          key={i}
          param={p}
          mechanisms={mechanisms}
          onChange={(update) => patch(i, update)}
          onRemove={() => onChange(value.filter((_, j) => j !== i))}
        />
      ))}
      <Button
        size="sm"
        variant="outline"
        className="w-full"
        onClick={() => onChange([...value, emptyParam(mechanisms[0] ?? "")])}
      >
        <Plus className="mr-2 h-3 w-3" />
        Add section parameter
      </Button>
    </div>
  );
};
