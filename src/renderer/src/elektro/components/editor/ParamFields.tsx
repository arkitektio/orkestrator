import { Input } from "@/core/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/core/ui/select";
import { MechanismParameterFragment } from "../../api/graphql";

/** Pick one of `names` (pinned mechanisms). */
export const MechanismSelect = ({
  value,
  names,
  onChange,
}: {
  value: string;
  names: string[];
  onChange: (name: string) => void;
}) => (
  <Select value={value || undefined} onValueChange={onChange}>
    <SelectTrigger className="h-7 font-mono text-xs">
      <SelectValue placeholder="mechanism" />
    </SelectTrigger>
    <SelectContent>
      {names.length === 0 ? (
        <div className="px-2 py-1.5 text-[11px] text-muted-foreground">Pin a mechanism first</div>
      ) : (
        names.map((name) => (
          <SelectItem key={name} value={name} className="font-mono text-xs">
            {name}
          </SelectItem>
        ))
      )}
    </SelectContent>
  </Select>
);

/** Pick a parameter the mechanism declares; free text while its definition is unknown. */
export const ParamSelect = ({
  value,
  parameters,
  onChange,
}: {
  value: string;
  parameters: MechanismParameterFragment[] | undefined;
  onChange: (param: string) => void;
}) =>
  parameters ? (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger className="h-7 font-mono text-xs">
        <SelectValue placeholder="param" />
      </SelectTrigger>
      <SelectContent>
        {parameters.map((p) => (
          <SelectItem key={p.name} value={p.name} className="font-mono text-xs" title={p.description ?? undefined}>
            {p.name}
            <span className="ml-2 text-[10px] text-muted-foreground">{p.unit}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ) : (
    <Input
      className="h-7 font-mono"
      placeholder="param"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );

/** The unit props a value input takes for a declared parameter. */
export const unitProps = (parameter: MechanismParameterFragment | undefined) =>
  parameter ? { units: [parameter.unit], defaultUnit: parameter.unit } : {};
