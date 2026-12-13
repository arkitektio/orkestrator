import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/core/ui/select";
import { Switch } from "@/core/ui/switch";
import { Plus, Trash2 } from "lucide-react";
import { useId } from "react";
import { BoundsTransform, DistributionKind } from "../../api/graphql";
import { boundsProblem, EditableSectionParam } from "../../lib/modelSerialization";
import { QuantityInput } from "@arkitektio/bsx/ports/forms/QuantityInput";
import { usePinnedParameters } from "./MechanismCatalog";
import { MechanismSelect, ParamSelect, unitProps } from "./ParamFields";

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
  const id = useId();
  const parameters = usePinnedParameters(param.mechanism);
  const declared = parameters?.find((p) => p.name === param.param);
  const uniform = param.distribution.kind === DistributionKind.Uniform;
  const problem = param.trainable && param.bounds ? boundsProblem(param.bounds) : null;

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
      <div className="flex items-center gap-2">
        <Switch
          id={id}
          checked={param.trainable}
          disabled={!uniform}
          onCheckedChange={(trainable) =>
            onChange({
              trainable,
              bounds: trainable
                ? (param.bounds ?? { lower: "", upper: "", transform: BoundsTransform.Log })
                : null,
            })
          }
        />
        <Label htmlFor={id} className="text-[11px]">
          Trainable{!uniform && " (uniform only)"}
        </Label>
      </div>
      {param.trainable && param.bounds && (
        <div className="space-y-1">
          <div className="grid grid-cols-2 gap-1.5">
            <QuantityInput
              placeholder="lower"
              value={param.bounds.lower}
              onChange={(lower) => onChange({ bounds: { ...param.bounds!, lower } })}
              {...unitProps(declared)}
            />
            <QuantityInput
              placeholder="upper"
              value={param.bounds.upper}
              onChange={(upper) => onChange({ bounds: { ...param.bounds!, upper } })}
              {...unitProps(declared)}
            />
          </div>
          <Select
            value={param.bounds.transform}
            onValueChange={(transform) =>
              onChange({ bounds: { ...param.bounds!, transform: transform as BoundsTransform } })
            }
          >
            <SelectTrigger className="h-7 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={BoundsTransform.Log} className="text-xs">LOG</SelectItem>
              <SelectItem value={BoundsTransform.Linear} className="text-xs">LINEAR</SelectItem>
            </SelectContent>
          </Select>
          {problem && <p className="text-[11px] text-destructive">{problem}</p>}
        </div>
      )}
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
 * value in that parameter's unit, and whether a fit may change it (uniform
 * only, within bounds). Linear and expression distributions round-trip as read.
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
