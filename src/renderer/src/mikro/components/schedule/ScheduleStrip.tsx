import { MikroEvent, MikroPlannedEvent } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { cn } from "@/core/util/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type MouseEvent, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BusyKind, type BusyTimeRefFragment, useGetSetupScheduleQuery } from "../../api/graphql";
import {
  addDays,
  clipToDay,
  hoursShown,
  MINUTE_MS,
  rangeText,
  sameDay,
  type Span,
  slotAt,
  spanOf,
  startOfWeek,
  weekDays,
  weekText,
} from "./scheduleTime";

/** How each kind of busy time is drawn: a plan in the brand colour, a recorded event in amber, a block hatched. */
export const BUSY_CLASS: Record<BusyKind, string> = {
  [BusyKind.Plan]: "bg-primary/70 text-primary-foreground",
  [BusyKind.Event]: "bg-amber-500/70 text-white",
  [BusyKind.Block]: "bg-[repeating-linear-gradient(135deg,var(--color-destructive)_0_4px,transparent_4px_8px)] bg-destructive/20 text-destructive",
};

const BUSY_LABEL: Record<BusyKind, string> = {
  [BusyKind.Plan]: "Planned",
  [BusyKind.Event]: "Done",
  [BusyKind.Block]: "Blocked",
};

/** What a busy time says on hover: what takes it, or only that it is taken. */
export const busyTitle = (busy: BusyTimeRefFragment): string => {
  const when = rangeText(busy.start, busy.end);
  if (busy.hidden) return `Taken · ${when}`;
  if (busy.kind === BusyKind.Block) return `Blocked${busy.block?.reason ? `: ${busy.block.reason}` : ""} · ${when}`;
  const name = busy.plan?.name ?? busy.plan?.protocol?.name ?? busy.event?.name ?? busy.event?.protocol?.name ?? BUSY_LABEL[busy.kind];
  return `${BUSY_LABEL[busy.kind]}: ${name} · ${when}`;
};

const Legend = () => (
  <div className="flex flex-wrap items-center gap-3 text-[0.65rem] text-muted-foreground">
    <span className="flex items-center gap-1">
      <span className="size-2.5 rounded-sm bg-emerald-500/30 ring-1 ring-emerald-500/60" /> Free
    </span>
    {[BusyKind.Plan, BusyKind.Event, BusyKind.Block].map((kind) => (
      <span key={kind} className="flex items-center gap-1">
        <span className={cn("size-2.5 rounded-sm", BUSY_CLASS[kind])} /> {BUSY_LABEL[kind]}
      </span>
    ))}
    <span className="flex items-center gap-1">
      <span className="size-2.5 rounded-sm bg-muted-foreground/20" /> Closed
    </span>
  </div>
);

/**
 * A setup's week as one row per day: grey where it is closed, what takes it
 * coloured by kind (a plan, a recorded event, a block), and the free windows
 * long enough for `minimumMinutes` in green. With `onPick`, clicking a free
 * window picks a slot there (snapped, and moved back so `minimumMinutes`
 * fits); `selected` is drawn as an outline. A plan or an event opens on click.
 */
export const ScheduleStrip = ({
  setup,
  minimumMinutes,
  selected,
  onPick,
  around,
  className,
}: {
  setup: string;
  minimumMinutes?: number | null;
  selected?: { start: Date; end: Date } | null;
  onPick?: (start: Date) => void;
  /** The day whose week it opens on; today when left out. */
  around?: Date | null;
  className?: string;
}) => {
  const navigate = useNavigate();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(around ?? new Date()));
  const days = useMemo(() => weekDays(weekStart), [weekStart]);
  const { data, previousData, error, loading } = useGetSetupScheduleQuery({
    variables: {
      setup,
      start: weekStart.toISOString(),
      end: addDays(weekStart, 7).toISOString(),
      minimumMinutes: minimumMinutes ?? null,
    },
  });
  const schedule = (data ?? previousData)?.setupSchedule;
  const open = useMemo(() => (schedule?.open ?? []).map(spanOf), [schedule]);
  const free = useMemo(() => (schedule?.free ?? []).map(spanOf), [schedule]);
  const busy = schedule?.busy ?? [];
  const picked: Span | null = selected ? { start: selected.start.getTime(), end: selected.end.getTime() } : null;
  const [first, last] = hoursShown([...open, ...busy.map(spanOf), ...(picked ? [picked] : [])], days);
  const shown = (last - first) * 60;
  const place = (from: number, to: number) => ({
    left: `${(Math.max(from - first * 60, 0) / shown) * 100}%`,
    width: `${((Math.min(to, last * 60) - Math.max(from, first * 60)) / shown) * 100}%`,
  });
  const visible = (from: number, to: number) => to > first * 60 && from < last * 60;
  const ticks = Array.from({ length: last - first + 1 }, (_, index) => first + index).filter((hour) => (last - first > 12 ? hour % 2 === 0 : true));
  const now = new Date();

  const pickAt = (day: Date) => (event: MouseEvent<HTMLDivElement>) => {
    if (!onPick) return;
    const box = event.currentTarget.getBoundingClientRect();
    const minutes = first * 60 + ((event.clientX - box.left) / box.width) * shown;
    const at = day.getTime() + minutes * MINUTE_MS;
    const start = slotAt(free, at, minimumMinutes);
    if (start != null) onPick(new Date(start));
  };

  return (
    <div className={cn("flex min-w-0 flex-col gap-2 select-none", className)}>
      <div className="flex items-center gap-1">
        <Button type="button" variant="ghost" size="icon" className="size-7" title="A week back" onClick={() => setWeekStart(addDays(weekStart, -7))}>
          <ChevronLeft className="size-4" />
        </Button>
        <div className="min-w-0 text-sm font-medium tabular-nums">{weekText(weekStart)}</div>
        <Button type="button" variant="ghost" size="icon" className="size-7" title="A week on" onClick={() => setWeekStart(addDays(weekStart, 7))}>
          <ChevronRight className="size-4" />
        </Button>
        {!days.some((day) => sameDay(day, now)) && (
          <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setWeekStart(startOfWeek(now))}>
            This week
          </Button>
        )}
        <div className="ml-auto">
          <Legend />
        </div>
      </div>
      {error && <ErrorNote error={error} title="Couldn't load its schedule" />}
      <div className={cn("grid grid-cols-[3.5rem_1fr] gap-x-2 gap-y-1", loading && !schedule && "opacity-50")}>
        <div />
        <div className="relative h-4">
          {ticks.map((hour) => (
            <span
              key={hour}
              className="absolute -translate-x-1/2 text-[0.6rem] tabular-nums text-muted-foreground first:translate-x-0 last:-translate-x-full"
              style={{ left: `${((hour - first) / (last - first)) * 100}%` }}
            >
              {String(hour).padStart(2, "0")}
            </span>
          ))}
        </div>
        {days.map((day) => {
          const today = sameDay(day, now);
          const nowMinutes = now.getHours() * 60 + now.getMinutes();
          return (
            <div key={day.toISOString()} className="contents">
              <div className={cn("flex items-center text-xs tabular-nums text-muted-foreground", today && "font-semibold text-foreground")}>
                {day.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}
              </div>
              <div
                className={cn("relative h-7 overflow-hidden rounded-md bg-muted-foreground/15", onPick && "cursor-pointer")}
                onClick={pickAt(day)}
              >
                {open.map((span, index) => {
                  const part = clipToDay(span, day);
                  return part && visible(part.from, part.to) ? (
                    <div key={`open-${index}`} className="absolute inset-y-0 bg-background" style={place(part.from, part.to)} />
                  ) : null;
                })}
                {free.map((span, index) => {
                  const part = clipToDay(span, day);
                  return part && visible(part.from, part.to) ? (
                    <div
                      key={`free-${index}`}
                      className={cn("absolute inset-y-0.5 rounded-sm bg-emerald-500/15 ring-1 ring-inset ring-emerald-500/40", onPick && "hover:bg-emerald-500/30")}
                      style={place(part.from, part.to)}
                      title={`Free · ${rangeText(span.start, span.end)}`}
                    />
                  ) : null;
                })}
                {busy.map((item, index) => {
                  const part = clipToDay(spanOf(item), day);
                  if (!part || !visible(part.from, part.to)) return null;
                  const link = item.hidden
                    ? null
                    : item.plan
                      ? MikroPlannedEvent.linkBuilder(item.plan.id)
                      : item.event
                        ? MikroEvent.linkBuilder(item.event.id)
                        : null;
                  return (
                    <div
                      key={`busy-${index}`}
                      title={busyTitle(item)}
                      className={cn(
                        "absolute inset-y-0.5 truncate rounded-sm px-1 text-[0.6rem] leading-6",
                        item.hidden ? "bg-muted-foreground/40" : BUSY_CLASS[item.kind],
                        link && "cursor-pointer hover:brightness-110",
                      )}
                      style={place(part.from, part.to)}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (link) navigate(link);
                      }}
                    >
                      {!item.hidden && item.kind !== BusyKind.Block && (item.plan?.name ?? item.plan?.protocol?.name ?? item.event?.name ?? item.event?.protocol?.name)}
                    </div>
                  );
                })}
                {picked &&
                  (() => {
                    const part = clipToDay(picked, day);
                    return part && visible(part.from, part.to) ? (
                      <div className="pointer-events-none absolute inset-y-0 rounded-sm border-2 border-dashed border-foreground" style={place(part.from, part.to)} />
                    ) : null;
                  })()}
                {today && visible(nowMinutes, nowMinutes + 1) && (
                  <div className="pointer-events-none absolute inset-y-0 w-px bg-destructive" style={place(nowMinutes, nowMinutes)} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
