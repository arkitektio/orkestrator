import { Label } from "@/core/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";

/** Seconds before its time a planned task reminds; null is the server's default (15 minutes). */
const CHOICES: { value: number | null; label: string }[] = [
  { value: 0, label: "Not before it starts" },
  { value: 5 * 60, label: "5 minutes before" },
  { value: null, label: "15 minutes before" },
  { value: 30 * 60, label: "30 minutes before" },
  { value: 60 * 60, label: "An hour before" },
  { value: 24 * 60 * 60, label: "A day before" },
];

const key = (value: number | null) => (value === null ? "default" : String(value));

/** When a planned task says it is upcoming: in the planner's rail and the doer's inbox. */
export const RemindPicker = ({ id, value, onChange }: { id: string; value: number | null; onChange: (value: number | null) => void }) => (
  <div className="flex items-center gap-3">
    <Label htmlFor={id} className="shrink-0">
      Remind
    </Label>
    <Select value={key(value)} onValueChange={(chosen) => onChange(CHOICES.find((choice) => key(choice.value) === chosen)?.value ?? null)}>
      <SelectTrigger id={id} className="h-8">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {CHOICES.map((choice) => (
          <SelectItem key={key(choice.value)} value={key(choice.value)}>
            {choice.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);
