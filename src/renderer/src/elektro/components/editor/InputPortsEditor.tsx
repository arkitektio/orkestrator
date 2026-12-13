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
import { Slider } from "@/core/ui/slider";
import { Plus, Trash2 } from "lucide-react";
import { InputPortKind } from "../../api/graphql";
import { EditableInputPort } from "../../lib/modelSerialization";

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-1">
    <Label className="text-[10px]">{label}</Label>
    {children}
  </div>
);

/** Where stimuli are played into the model: id, kind, cell, section and position. */
export const InputPortsEditor = ({
  value,
  sectionsByCell,
  onChange,
}: {
  value: EditableInputPort[];
  /** Cell id → its section ids: the location choices. */
  sectionsByCell: Map<string, string[]>;
  onChange: (ports: EditableInputPort[]) => void;
}) => {
  const cells = [...sectionsByCell.keys()];
  const patch = (index: number, update: Partial<EditableInputPort>) =>
    onChange(value.map((p, i) => (i === index ? { ...p, ...update } : p)));
  const add = () => {
    const cell = cells[0] ?? "";
    const taken = new Set(value.map((p) => p.id));
    let n = value.length + 1;
    while (taken.has(`input${n}`)) n += 1;
    onChange([
      ...value,
      {
        id: `input${n}`,
        kind: InputPortKind.Current,
        cell,
        location: sectionsByCell.get(cell)?.[0] ?? "",
        position: 0.5,
      },
    ]);
  };

  return (
    <div className="flex flex-col gap-2 px-1 pt-2">
      {value.length === 0 && (
        <p className="px-1 py-2 text-[11px] text-muted-foreground">
          No input ports. Add one to play a stimulus into a section.
        </p>
      )}
      {value.map((port, i) => (
        <div key={i} className="space-y-2 rounded-md border p-2">
          <div className="flex items-center gap-1">
            <Input
              className="h-7 font-mono"
              value={port.id}
              onChange={(e) => patch(i, { id: e.target.value })}
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 flex-none p-0 text-destructive"
              title="Delete"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Kind">
              <Select value={port.kind} onValueChange={(kind) => patch(i, { kind: kind as InputPortKind })}>
                <SelectTrigger className="h-7 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={InputPortKind.Current} className="text-xs">current</SelectItem>
                  <SelectItem value={InputPortKind.VoltageClamp} className="text-xs">voltage clamp</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Cell">
              <Select
                value={port.cell || undefined}
                onValueChange={(cell) => patch(i, { cell, location: sectionsByCell.get(cell)?.[0] ?? "" })}
              >
                <SelectTrigger className="h-7 font-mono text-xs">
                  <SelectValue placeholder="cell" />
                </SelectTrigger>
                <SelectContent>
                  {cells.map((cell) => (
                    <SelectItem key={cell} value={cell} className="font-mono text-xs">
                      {cell}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="Section">
            <Select value={port.location || undefined} onValueChange={(location) => patch(i, { location })}>
              <SelectTrigger className="h-7 font-mono text-xs">
                <SelectValue placeholder="Pick a section" />
              </SelectTrigger>
              <SelectContent>
                {(sectionsByCell.get(port.cell) ?? []).map((id) => (
                  <SelectItem key={id} value={id} className="font-mono text-xs">
                    {id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={`Position (${port.position.toFixed(2)})`}>
            <Slider
              min={0}
              max={1}
              step={0.01}
              value={[port.position]}
              onValueChange={([position]) => patch(i, { position })}
            />
          </Field>
        </div>
      ))}
      <Button size="sm" variant="outline" className="w-full" onClick={add} disabled={cells.length === 0}>
        <Plus className="mr-2 h-3 w-3" />
        Add input port
      </Button>
    </div>
  );
};
