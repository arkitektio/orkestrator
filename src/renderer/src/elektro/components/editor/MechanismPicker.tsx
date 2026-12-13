import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/core/ui/select";
import { X } from "lucide-react";
import { shortHash } from "../../lib/mechanisms";
import { useMechanismCatalog } from "./MechanismCatalog";

interface MechanismPickerProps {
  /** The compartment's mechanisms, by pin name. */
  value: string[];
  onChange: (mechanisms: string[]) => void;
}

/**
 * Edits a compartment's mechanisms. Picking a server mechanism pins it in
 * `config.mechanisms` (replacing a pin of the same name) and adds its name.
 */
export const MechanismPicker = ({ value, onChange }: MechanismPickerProps) => {
  const { pins, byHash, pin } = useMechanismCatalog();
  const pinnedHash = new Map(pins.map((p) => [p.name, p.hash] as const));
  // Every known definition, less the ones already in use here under their pin.
  const choices = [...byHash.values()]
    .filter((m) => !(value.includes(m.name) && pinnedHash.get(m.name) === m.hash))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-1.5">
      {value.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">No mechanisms.</p>
      ) : (
        <div className="flex flex-wrap gap-1">
          {value.map((name) => {
            const hash = pinnedHash.get(name);
            return (
              <span
                key={name}
                className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium"
                title={hash ?? "Not pinned"}
              >
                {name}
                {!hash && <span className="text-destructive">unpinned</span>}
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground"
                  title={`Remove ${name}`}
                  onClick={() => onChange(value.filter((m) => m !== name))}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
      <Select
        value=""
        onValueChange={(hash) => {
          const mechanism = byHash.get(hash);
          if (!mechanism) return;
          if (pinnedHash.get(mechanism.name) !== hash) pin(mechanism);
          if (!value.includes(mechanism.name)) onChange([...value, mechanism.name]);
        }}
      >
        <SelectTrigger className="h-7">
          <SelectValue placeholder="Add mechanism…" />
        </SelectTrigger>
        <SelectContent>
          {choices.length === 0 ? (
            <div className="px-2 py-1.5 text-[11px] text-muted-foreground">No more mechanisms</div>
          ) : (
            choices.map((m) => (
              <SelectItem key={m.hash} value={m.hash}>
                <span className="font-mono">{m.name}</span>
                <span className="ml-2 font-mono text-[10px] text-muted-foreground">
                  {shortHash(m.hash)}
                  {pinnedHash.has(m.name) && pinnedHash.get(m.name) !== m.hash && " · repin"}
                </span>
              </SelectItem>
            ))
          )}
        </SelectContent>
      </Select>
    </div>
  );
};
