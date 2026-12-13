import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { EditableModelWide } from "../../lib/modelSerialization";
import { QuantityInput } from "@arkitektio/bsx/ports/forms/QuantityInput";
import { IonListEditor } from "./IonListEditor";
import { X } from "lucide-react";
import { shortHash } from "../../lib/mechanisms";
import { MechanismParamsEditor } from "./MechanismParamsEditor";
import { BoundsTransform, ModelField } from "../../api/graphql";
import { FieldTrainable } from "./Trainable";

/**
 * Edits the model-wide config: temperature, initial potential, label, default ra / cm
 * (each optionally trainable), default ions, mechanism pins and model-wide mechanism
 * parameters. Controlled via `patch`.
 */
export const ModelConfigPanel = ({
  value,
  patch,
}: {
  value: EditableModelWide;
  patch: (update: Partial<EditableModelWide>) => void;
}) => (
  <div className="flex flex-col gap-4 pt-2 px-1">
    <div className="space-y-1">
      <Label className="text-xs">Label</Label>
      <Input
        className="h-8"
        placeholder="optional label"
        value={value.label ?? ""}
        onChange={(e) => patch({ label: e.target.value || null })}
      />
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div className="space-y-1">
        <Label className="text-xs">Temperature</Label>
        <QuantityInput
          dimension="temperature"
          value={value.temperature}
          onChange={(v) => patch({ temperature: v })}
        />
        <FieldTrainable
          field={ModelField.Temperature}
          trainables={value.trainables}
          onChange={(trainables) => patch({ trainables })}
          quantity={{ dimension: "temperature" }}
          transform={BoundsTransform.Linear}
        />
      </div>
      <div className="space-y-1">
        <Label className="text-xs">V init</Label>
        <QuantityInput
          dimension="voltage"
          value={value.vInit}
          onChange={(v) => patch({ vInit: v })}
        />
        <FieldTrainable
          field={ModelField.VInit}
          trainables={value.trainables}
          onChange={(trainables) => patch({ trainables })}
          quantity={{ dimension: "voltage" }}
          transform={BoundsTransform.Linear}
        />
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Axial resistivity (Ra)</Label>
        <QuantityInput
          dimension="resistivity"
          value={value.ra}
          onChange={(v) => patch({ ra: v })}
        />
        <FieldTrainable
          field={ModelField.Ra}
          trainables={value.trainables}
          onChange={(trainables) => patch({ trainables })}
          quantity={{ dimension: "resistivity" }}
        />
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Membrane capacitance (cm)</Label>
        <QuantityInput
          dimension="capacitance"
          value={value.cm}
          onChange={(v) => patch({ cm: v })}
        />
        <FieldTrainable
          field={ModelField.Cm}
          trainables={value.trainables}
          onChange={(trainables) => patch({ trainables })}
          quantity={{ dimension: "capacitance" }}
        />
      </div>
    </div>
    <div className="space-y-1.5">
      <Label className="text-xs">Default ions</Label>
      <IonListEditor ions={value.ions} onChange={(ions) => patch({ ions })} />
    </div>
    <div className="space-y-1.5">
      <Label className="text-xs">Pinned mechanisms</Label>
      {value.mechanisms.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">None. Add one to a compartment to pin it.</p>
      ) : (
        value.mechanisms.map((pin) => (
          <div key={pin.name} className="flex items-center gap-2 text-xs">
            <span className="min-w-0 flex-1 truncate font-mono">{pin.name}</span>
            <span className="font-mono text-muted-foreground" title={pin.hash}>
              {shortHash(pin.hash)}
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 w-6 p-0 text-muted-foreground"
              title={`Unpin ${pin.name}`}
              onClick={() => patch({ mechanisms: value.mechanisms.filter((p) => p.name !== pin.name) })}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        ))
      )}
    </div>
    <div className="space-y-1.5">
      <Label className="text-xs">Mechanism parameters</Label>
      <MechanismParamsEditor
        value={value.mechanismParams}
        onChange={(mechanismParams) => patch({ mechanismParams })}
      />
    </div>
  </div>
);
