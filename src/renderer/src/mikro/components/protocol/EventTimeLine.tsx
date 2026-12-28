import { Button } from "@/core/ui/button";
import { Calendar } from "@/core/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import { CalendarClock, Clock } from "lucide-react";
import { type ReactNode, useState } from "react";
import { clockOf, withClock } from "../entity/calendarDays";
import type { Glyph } from "../entity/reagentIcons";
import { after, endsEarly, type EventTime, LENGTHS, pickDay, thisMinute, timeLabel, withStart } from "./eventTime";

/**
 * When an event was, said as the first line of its text: "Done on 28 Dec 2026, 11:33 until
 * 13:00". Each time is a chip like the participants', opening a calendar with its clock.
 */
export const EventTimeLine = ({ time, onChange, className }: { time: EventTime; onChange: (time: EventTime) => void; className?: string }) => {
  const { start, end } = time;
  return (
    <p className={cn("leading-7", className)}>
      Done on
      <TimeChip
        name="Start"
        icon={CalendarClock}
        value={start}
        label={start ? timeLabel(start) : "unknown day"}
        onChange={(next) => onChange(withStart(time, next))}
        clear="Unknown"
        quick={(set) => <Quick onClick={() => set(thisMinute())}>Now</Quick>}
      />
      until
      <TimeChip
        name="End"
        icon={Clock}
        value={end}
        near={start}
        wrong={endsEarly(time)}
        label={end ? timeLabel(end, start) : "no end"}
        onChange={(next) => onChange({ start, end: next })}
        clear="No end"
        quick={(set) =>
          start &&
          LENGTHS.map(({ label, minutes }) => (
            <Quick key={label} onClick={() => set(after(start, minutes))}>
              {label}
            </Quick>
          ))
        }
      />
    </p>
  );
};

export const Quick = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <Button type="button" variant="outline" size="sm" onClick={onClick}>
    {children}
  </Button>
);

/** A time in a line of text, picked in a calendar with its clock. */
export const TimeChip = ({
  name,
  icon: Icon,
  value,
  near,
  wrong,
  label,
  onChange,
  clear,
  quick,
}: {
  name: string;
  icon: Glyph;
  value?: Date;
  /** What it comes after: days before it can't be picked, and a first pick takes its clock. */
  near?: Date;
  wrong?: boolean;
  label: string;
  onChange: (value: Date | undefined) => void;
  /** What leaving it out means. */
  clear: string;
  quick: (set: (value: Date) => void) => ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  const done = (next: Date | undefined) => {
    onChange(next);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${name}: ${label}`}
          className={cn(
            "mx-1 inline-flex cursor-pointer items-center gap-1 rounded-md border px-1.5 align-baseline text-[0.92em] leading-normal font-medium outline-hidden hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-ring",
            wrong
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : value
                ? "border-primary/30 bg-primary/10"
                : "border-dashed border-muted-foreground/50 text-muted-foreground",
          )}
        >
          <Icon className="size-3.5 shrink-0" />
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-2 p-3">
        <Calendar
          mode="single"
          required
          selected={value}
          defaultMonth={value ?? near}
          onSelect={(day) => onChange(pickDay(day, value, near))}
          disabled={near ? { before: near } : undefined}
          weekStartsOn={1}
          className="p-0 [--cell-size:--spacing(8)]"
          classNames={{ today: "font-semibold text-primary", week: "mt-0.5 flex w-full" }}
        />
        <div className="flex items-center gap-1.5 border-t border-border/60 pt-2">
          <input
            type="time"
            aria-label={`${name} time`}
            value={value ? clockOf(value) : ""}
            disabled={!value}
            onChange={(event) => value && event.target.value && onChange(withClock(value, event.target.value))}
            onKeyDown={(event) => event.key === "Enter" && setOpen(false)}
            className="h-7 rounded-md bg-muted px-2 text-sm tabular-nums outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 [&::-webkit-calendar-picker-indicator]:hidden"
          />
          {quick(done)}
          {value && (
            <Button type="button" variant="ghost" size="sm" className="ml-auto text-muted-foreground" onClick={() => done(undefined)}>
              {clear}
            </Button>
          )}
        </div>
        {wrong && <p className="text-destructive">It ends before it starts.</p>}
      </PopoverContent>
    </Popover>
  );
};
