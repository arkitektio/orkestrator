import type { ScreenBox } from "@/core/dialogs/DialogProvider";
import { cn } from "@/core/util/utils";
import { type ReactNode, useMemo } from "react";
import { atMinutes, openFrom } from "./calendarView";
import { DAY_MINUTES, WEEKDAY_SHORT, clipToDay, sameDay } from "./scheduleTime";
import type { GridItem } from "./TimeGrid";

/** The lines a day shows before "N more". */
const SHOWN = 4;
/** Where a plan made by double-clicking a day starts. */
const DAY_START_MINUTES = 9 * 60;

/**
 * A month as whole weeks, Monday first. Each day lists what is on it, soonest
 * first, one line each (`renderLine`); double-clicking a day plans on it from
 * 09:00 (today: from the next quarter hour, once 09:00 has passed; a day gone
 * by plans nothing), and its date (or "N more") opens the day.
 */
export const MonthGrid = <T extends GridItem>({
  days,
  month,
  items,
  renderLine,
  onPlan,
  onOpenDay,
  dayExtra,
}: {
  days: readonly Date[];
  /** Any day of the month shown: days outside it are its neighbours', drawn faint. */
  month: Date;
  items: readonly T[];
  renderLine: (item: T) => ReactNode;
  /** Without it, double-clicking a day does nothing. */
  onPlan?: (start: Date, end?: Date, at?: ScreenBox) => void;
  onOpenDay: (day: Date) => void;
  /** Beside a day's date (its runs). */
  dayExtra?: (day: Date) => ReactNode;
}) => {
  const today = new Date();
  const byDay = useMemo(() => days.map((day) => items.filter((item) => clipToDay(item.span, day))), [days, items]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto rounded-md border bg-background">
      <div className="sticky top-0 z-10 grid min-w-[48rem] grid-cols-7 border-b bg-background/95 backdrop-blur">
        {WEEKDAY_SHORT.map((weekday, index) => (
          <span key={weekday} className={cn("px-2 py-1.5 text-xs uppercase tracking-wider text-muted-foreground", index > 0 && "border-l")}>
            {weekday}
          </span>
        ))}
      </div>
      <div className="grid min-w-[48rem] flex-1 grid-cols-7" style={{ gridAutoRows: "minmax(7rem, 1fr)" }}>
        {days.map((day, index) => {
          const inMonth = day.getMonth() === month.getMonth() && day.getFullYear() === month.getFullYear();
          const isToday = sameDay(day, today);
          const canPlan = !!onPlan && openFrom(day, today) < DAY_MINUTES;
          const dayItems = byDay[index]!;
          const hidden = dayItems.length - SHOWN;
          return (
            <div
              key={day.toISOString()}
              className={cn("flex min-w-0 select-none flex-col gap-px p-1", index % 7 > 0 && "border-l", index >= 7 && "border-t", !inMonth && "bg-muted/30", onPlan && !canPlan && "cursor-not-allowed")}
              onDoubleClick={(event) => {
                if (!onPlan || (event.target as HTMLElement).closest("a, button")) return;
                // A day gone by plans nothing; today plans from now on.
                const from = openFrom(day, new Date());
                if (from >= DAY_MINUTES) return;
                const rect = event.currentTarget.getBoundingClientRect();
                onPlan(atMinutes(day, Math.max(DAY_START_MINUTES, from)), undefined, { x: rect.left, y: rect.top, width: rect.width, height: rect.height });
              }}
            >
              <div className="mb-0.5 flex items-center justify-between">
              <button
                type="button"
                className={cn(
                  "flex size-6 items-center justify-center self-start rounded-full text-xs tabular-nums hover:bg-muted",
                  !inMonth && "text-muted-foreground/60",
                  isToday && "bg-primary font-semibold text-primary-foreground hover:bg-primary/90",
                )}
                title={`Open ${day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}`}
                onClick={() => onOpenDay(day)}
              >
                {day.getDate()}
              </button>
              {dayExtra?.(day)}
              </div>
              {dayItems.slice(0, hidden > 0 ? SHOWN - 1 : SHOWN).map((item) => (
                <div key={item.key} className="min-w-0">
                  {renderLine(item)}
                </div>
              ))}
              {hidden > 0 && (
                <button type="button" className="self-start rounded px-1 text-[0.7rem] text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => onOpenDay(day)}>
                  {hidden + 1} more
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
