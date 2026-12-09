import { Button } from "@/core/ui/button";
import { Calendar } from "@/core/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import { format, isValid, parse } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

/** A calendar day as text: "2026-12-09". No time, no zone. */
export type DayText = string;

const DAY = "yyyy-MM-dd";

/** "2026-12-09" (or an ISO time that starts with one) as that day, local midnight; anything else is no day. */
export const parseDay = (text: unknown): Date | undefined => {
  if (typeof text !== "string") return undefined;
  const head = /^\d{4}-\d{2}-\d{2}/.exec(text.trim())?.[0];
  if (!head) return undefined;
  const day = parse(head, DAY, new Date());
  return isValid(day) ? day : undefined;
};

/** A day as "2026-12-09", read in local time: picking the 9th never stores the 8th. */
export const formatDay = (day: Date): DayText => format(day, DAY);

// Wide enough for a birth date and for an expiry years ahead, the caption's dropdowns get there.
const START = new Date(1900, 0);
const END = new Date(2100, 11);

/**
 * A month to pick one day from, with Today and Clear under it. What you pick
 * comes back as "2026-12-09"; Clear as undefined.
 */
export const DayCalendar = ({
  value,
  onPick,
  clearable = true,
}: {
  value?: DayText;
  onPick: (day: DayText | undefined) => void;
  clearable?: boolean;
}) => {
  const selected = parseDay(value);
  return (
    <div className="flex flex-col">
      <Calendar
        mode="single"
        selected={selected}
        defaultMonth={selected}
        onSelect={(day) => day && onPick(formatDay(day))}
        captionLayout="dropdown"
        startMonth={START}
        endMonth={END}
        autoFocus
      />
      <div className="flex items-center justify-between gap-2 border-t px-3 pt-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => onPick(formatDay(new Date()))}>
          Today
        </Button>
        {clearable && (
          <Button type="button" variant="ghost" size="sm" disabled={!value} onClick={() => onPick(undefined)}>
            Clear
          </Button>
        )}
      </div>
    </div>
  );
};

/** How a day reads on a button: "9 Dec 2026". Text that is no day shows as it is. */
export const dayLabel = (value?: DayText): string | undefined => {
  const day = parseDay(value);
  return day ? format(day, "d MMM yyyy") : value || undefined;
};

/**
 * A button that shows the day and opens the month to pick another. For a
 * date without a time; `DateTimePicker` is for a moment.
 */
export const DatePicker = ({
  value,
  onChange,
  placeholder = "Pick a day",
  clearable = true,
  disabled,
  className,
  id,
  icon = <CalendarIcon className="size-4 text-muted-foreground" />,
}: {
  value?: DayText;
  onChange: (day: DayText | undefined) => void;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
  icon?: ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  const label = dayLabel(value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn("w-full justify-start gap-2 font-normal", !label && "text-muted-foreground", className)}
        >
          {icon}
          {label ?? placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 pb-2" align="start">
        <DayCalendar
          value={value}
          clearable={clearable}
          onPick={(day) => {
            onChange(day);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
};
