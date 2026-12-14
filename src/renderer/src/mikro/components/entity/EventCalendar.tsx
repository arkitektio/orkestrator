import { Button } from "@/core/ui/button";
import { cn } from "@/core/util/utils";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { useMemo } from "react";
import { addMonths, type CalendarMark, dayKey, monthGrid } from "./calendarDays";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Labels a day cell has room for; the rest is "+N" (all of them in its tooltip). */
const SHOWN = 2;

/**
 * A month as a fixed six-week grid of days, each with the events on it: the one being moved
 * (`editing`, in the brand colour), the entity's own (solid) and its lineage's (dashed). The day
 * it was made says so; days before it are shaded. Clicking a day picks it. Always 40rem by six
 * weeks, so it does not jump from month to month.
 */
export const EventCalendar = ({
  month,
  onMonth,
  marks,
  editing,
  start,
  end,
  born,
  onPick,
}: {
  month: Date;
  onMonth: (month: Date) => void;
  marks: readonly CalendarMark[];
  editing: string;
  start: Date | null;
  end: Date | null;
  born?: string | null;
  onPick: (day: Date) => void;
}) => {
  const byDay = useMemo(() => {
    const days = new Map<string, CalendarMark[]>();
    for (const mark of marks) days.set(dayKey(mark.start), [...(days.get(dayKey(mark.start)) ?? []), mark]);
    return days;
  }, [marks]);
  const today = dayKey(new Date());
  const startKey = start ? dayKey(start) : null;
  const endKey = end ? dayKey(end) : null;
  const bornKey = born ? dayKey(born) : null;
  const label = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  return (
    <div className="w-[40rem] max-w-full select-none">
      <div className="mb-2 flex items-center gap-1">
        <Button type="button" variant="ghost" size="icon" className="size-7" title="A year back" onClick={() => onMonth(addMonths(month, -12))}>
          <ChevronsLeft className="size-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="size-7" title="A month back" onClick={() => onMonth(addMonths(month, -1))}>
          <ChevronLeft className="size-4" />
        </Button>
        <div className="flex-1 text-center text-sm font-medium tabular-nums">{label}</div>
        <Button type="button" variant="ghost" size="icon" className="size-7" title="A month on" onClick={() => onMonth(addMonths(month, 1))}>
          <ChevronRight className="size-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="size-7" title="A year on" onClick={() => onMonth(addMonths(month, 12))}>
          <ChevronsRight className="size-4" />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60">
        {WEEKDAYS.map((weekday) => (
          <div key={weekday} className="bg-background py-1 text-center text-[0.65rem] uppercase tracking-wider text-muted-foreground">
            {weekday}
          </div>
        ))}
        {monthGrid(month).map((day) => {
          const key = dayKey(day);
          const inMonth = day.getMonth() === month.getMonth();
          const dayMarks = byDay.get(key) ?? [];
          const isStart = key === startKey;
          const isEnd = key === endKey;
          const inRange = !!startKey && !!endKey && key > startKey && key < endKey;
          const beforeBorn = !!bornKey && key < bornKey;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onPick(day)}
              title={dayMarks.map((mark) => `${mark.own ? "" : "(lineage) "}${mark.name}`).join("\n") || undefined}
              className={cn(
                "flex h-[4.5rem] min-w-0 flex-col gap-0.5 bg-background p-1 text-left transition-colors hover:bg-muted/60",
                !inMonth && "bg-muted/20 text-muted-foreground/60",
                inRange && "bg-primary/10",
                beforeBorn && "bg-[repeating-linear-gradient(135deg,transparent_0_6px,var(--color-border)_6px_7px)]",
              )}
            >
              <span className="flex items-center gap-1">
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full text-[0.7rem] tabular-nums",
                    key === today && "font-semibold underline underline-offset-2",
                    isStart && "bg-primary text-primary-foreground",
                    isEnd && !isStart && "ring-2 ring-primary",
                  )}
                >
                  {day.getDate()}
                </span>
                {key === bornKey && <span className="truncate text-[0.6rem] text-primary">made</span>}
              </span>
              {dayMarks.slice(0, SHOWN).map((mark) => (
                <span
                  key={mark.id}
                  className={cn(
                    "truncate rounded px-1 text-[0.6rem] leading-4",
                    mark.id === editing
                      ? "bg-primary/20 font-medium text-foreground"
                      : mark.own
                        ? "bg-muted text-foreground/90"
                        : "border border-dashed border-muted-foreground/40 text-muted-foreground",
                  )}
                >
                  {mark.name}
                </span>
              ))}
              {dayMarks.length > SHOWN && <span className="text-[0.6rem] text-muted-foreground">+{dayMarks.length - SHOWN}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
};
