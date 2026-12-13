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
import { Plus, Trash2 } from "lucide-react";
import { BoundsTransform, IonField, IonStyle } from "../../api/graphql";
import { EditableIon } from "../../lib/modelSerialization";
import { QuantityInput } from "@arkitektio/bsx/ports/forms/QuantityInput";
import { FieldTrainable } from "./Trainable";

const ION_STYLES: { value: IonStyle; label: string }[] = [
  { value: IonStyle.FixedReversal, label: "Fixed reversal" },
  { value: IonStyle.Nernst, label: "Nernst" },
  { value: IonStyle.Accumulated, label: "Accumulated" },
];

const emptyIon = (): EditableIon => ({
  ion: "",
  style: IonStyle.FixedReversal,
  reversalPotential: null,
  internalConcentration: null,
  externalConcentration: null,
  trainables: [],
});

/** The trainables a style keeps: a reversal potential only when fixed, an internal one never when accumulated. */
const allowed = (trainables: EditableIon["trainables"], style: IonStyle) =>
  trainables.filter(
    (t) =>
      !(t.field === IonField.ReversalPotential && style !== IonStyle.FixedReversal) &&
      !(t.field === IonField.InternalConcentration && style === IonStyle.Accumulated),
  );

/**
 * Controlled editor for a list of `Ion`s — used both per-compartment and for the
 * model-wide default ions. Owns no state; every change re-emits the whole list.
 */
export const IonListEditor = ({
  ions,
  onChange,
}: {
  ions: EditableIon[];
  onChange: (ions: EditableIon[]) => void;
}) => {
  const patch = (index: number, update: Partial<EditableIon>) =>
    onChange(ions.map((ion, i) => (i === index ? { ...ion, ...update } : ion)));

  return (
    <div className="space-y-2">
      {ions.length === 0 && (
        <p className="text-[11px] text-muted-foreground">No ions.</p>
      )}
      {ions.map((ion, i) => (
        <div key={i} className="space-y-1.5 rounded border p-2">
          <div className="flex items-center gap-1">
            <Input
              className="h-7 font-mono"
              placeholder="ion (e.g. na)"
              value={ion.ion}
              onChange={(e) => patch(i, { ion: e.target.value })}
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 flex-none p-0 text-muted-foreground"
              title="Remove ion"
              onClick={() => onChange(ions.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
          <Select
            value={ion.style}
            onValueChange={(v) => patch(i, { style: v as IonStyle, trainables: allowed(ion.trainables, v as IonStyle) })}
          >
            <SelectTrigger className="h-7">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ION_STYLES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="space-y-1">
            <Label className="text-[10px] text-muted-foreground">Reversal potential</Label>
            <QuantityInput
              dimension="voltage"
              value={ion.reversalPotential}
              onChange={(v) => patch(i, { reversalPotential: v })}
            />
            {ion.style === IonStyle.FixedReversal && (
              <FieldTrainable
                field={IonField.ReversalPotential}
                trainables={ion.trainables}
                onChange={(trainables) => patch(i, { trainables })}
                quantity={{ dimension: "voltage" }}
                transform={BoundsTransform.Linear}
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="space-y-1">
              <Label className="text-[10px] text-muted-foreground">Internal conc.</Label>
              <QuantityInput
                dimension="concentration"
                value={ion.internalConcentration}
                onChange={(v) => patch(i, { internalConcentration: v })}
              />
              {ion.style !== IonStyle.Accumulated && (
                <FieldTrainable
                  field={IonField.InternalConcentration}
                  trainables={ion.trainables}
                  onChange={(trainables) => patch(i, { trainables })}
                  quantity={{ dimension: "concentration" }}
                />
              )}
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] text-muted-foreground">External conc.</Label>
              <QuantityInput
                dimension="concentration"
                value={ion.externalConcentration}
                onChange={(v) => patch(i, { externalConcentration: v })}
              />
              <FieldTrainable
                field={IonField.ExternalConcentration}
                trainables={ion.trainables}
                onChange={(trainables) => patch(i, { trainables })}
                quantity={{ dimension: "concentration" }}
              />
            </div>
          </div>
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        className="w-full"
        onClick={() => onChange([...ions, emptyIon()])}
      >
        <Plus className="mr-2 h-3 w-3" />
        Add ion
      </Button>
    </div>
  );
};
