import { cn } from "@/core/util/utils";
import { type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BusyKind, type ListPlanFragment, useGetSetupScheduleQuery } from "../../api/graphql";
import { type CalendarItem, ItemBlock } from "./CalendarItems";
import { atMinutes, dateKey, dragSpan, placeInColumns } from "./calendarView";
import { BUSY_CLASS, busyTitle } from "./ScheduleStrip";
import { DAY_MINUTES, SNAP_MINUTES, addDays, clipToDay, clockOf, rangeText, sameDay, spanOf, startOfDay } from "./scheduleTime";

const HOUR_PX = 48;
/** The shortest a thing is drawn, so its name still shows. */
const MIN_ITEM_PX = 22;
/** Tall enough for the "To book a setup" flag. */
const TALL_PX = 64;
/** Where a day opens scrolled to: the working day, not midnight. */
const FIRST_HOUR = 7;
/** How far the pointer moves before a press is a drag, not a click. */
const DRAG_PX = 4;

const pxOf = (minutes: number) => (minutes / 60) * HOUR_PX;

type Drag = { day: number; from: number; to: number; y: number; moved: boolean };

/** The minute under the pointer in a day's column, 0 to 1440. */
const minuteAt = (event: { clientY: number; currentTarget: Element }) => {
  const rect = event.currentTarget.getBoundingClientRect();
  return Math.max(0, Math.min(DAY_MINUTES, ((event.clientY - rect.top) / rect.height) * DAY_MINUTES));
};

const useNow = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
};

/**
 * Days side by side on a time axis, for the week and day views. Dragging
 * along a day's empty time plans that stretch (snapped to 15 minutes);
 * double-clicking plans from that time for the protocol's duration. With a
 * `setup`, its closed hours are greyed and its blocks hatched behind.
 */
export const TimeGrid = ({
  days,
  items,
  setup,
  onPlan,
  onBook,
  onOpenDay,
}: {
  days: readonly Date[];
  items: readonly CalendarItem[];
  setup?: string | null;
  onPlan: (start: Date, end?: Date) => void;
  onBook: (plan: ListPlanFragment) => void;
  onOpenDay?: (day: Date) => void;
}) => {
  const scroller = useRef<HTMLDivElement>(null);
  const now = useNow();
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const setDragging = (next: Drag | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  // A new stretch of days opens at the working day.
  const firstKey = days.length ? dateKey(days[0]!) : "";
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = pxOf(FIRST_HOUR * 60) - 8;
  }, [firstKey, days.length]);

  // Escape lets go of a drag without planning.
  const dragging = drag != null;
  useEffect(() => {
    if (!dragging) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setDragging(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dragging]);

  const placed = useMemo(
    () =>
      days.map((day) =>
        placeInColumns(
          items.flatMap((item) => {
            const part = clipToDay(item.span, day);
            return part ? [{ item, ...part }] : [];
          }),
          (MIN_ITEM_PX / HOUR_PX) * 60,
        ),
      ),
    [days, items],
  );

  const first = days[0] ? startOfDay(days[0]) : new Date();
  const schedule = useGetSetupScheduleQuery({
    variables: { setup: setup ?? "", start: first.toISOString(), end: addDays(first, days.length).toISOString() },
    skip: !setup,
  });
  const shown = setup ? (schedule.data ?? schedule.previousData)?.setupSchedule : undefined;

  const columns = `3.5rem repeat(${days.length}, minmax(0, 1fr))`;
  const isOn = (event: ReactMouseEvent) => !!(event.target as HTMLElement).closest("[data-calendar-item]");

  const onDown = (event: ReactPointerEvent<HTMLDivElement>, index: number) => {
    if (event.button !== 0 || isOn(event)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const minute = minuteAt(event);
    setDragging({ day: index, from: minute, to: minute, y: event.clientY, moved: false });
  };
  const onMove = (event: ReactPointerEvent<HTMLDivElement>, index: number) => {
    const current = dragRef.current;
    if (!current || current.day !== index) return;
    // Near the scroller's edge the day scrolls on, so a drag can run past what shows.
    const box = scroller.current?.getBoundingClientRect();
    if (box && event.clientY < box.top + 56) scroller.current!.scrollBy(0, -12);
    else if (box && event.clientY > box.bottom - 24) scroller.current!.scrollBy(0, 12);
    setDragging({ ...current, to: minuteAt(event), moved: current.moved || Math.abs(event.clientY - current.y) > DRAG_PX });
  };
  const onUp = (index: number) => {
    const current = dragRef.current;
    setDragging(null);
    if (!current?.moved || current.day !== index) return;
    const span = dragSpan(days[index]!, current.from, current.to);
    onPlan(span.start, span.end);
  };

  return (
    <div ref={scroller} className="relative min-h-0 flex-1 select-none overflow-auto rounded-md border bg-background">
      <div className={cn(days.length > 1 && "min-w-[48rem]")}>
        <div className="sticky top-0 z-30 grid border-b bg-background/95 backdrop-blur" style={{ gridTemplateColumns: columns }}>
          <div />
          {days.map((day) => {
            const isToday = sameDay(day, now);
            const label = (
              <>
                <span className={cn("text-xs uppercase tracking-wider text-muted-foreground", isToday && "font-semibold text-foreground")}>
                  {day.toLocaleDateString(undefined, { weekday: "short" })}
                </span>
                <span className={cn("flex size-7 items-center justify-center rounded-full text-sm tabular-nums", isToday && "bg-primary text-primary-foreground")}>{day.getDate()}</span>
              </>
            );
            return onOpenDay && days.length > 1 ? (
              <button
                key={day.toISOString()}
                type="button"
                className="flex items-center justify-center gap-1.5 border-l py-1.5 hover:bg-muted/50"
                title={`Open ${day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}`}
                onClick={() => onOpenDay(day)}
              >
                {label}
              </button>
            ) : (
              <div key={day.toISOString()} className="flex items-center justify-center gap-1.5 border-l py-1.5">
                {label}
              </div>
            );
          })}
        </div>

        <div className="grid" style={{ gridTemplateColumns: columns, height: pxOf(DAY_MINUTES) }}>
          <div className="relative">
            {Array.from({ length: 23 }, (_, index) => index + 1).map((hour) => (
              <span key={hour} className="absolute right-2 -translate-y-1/2 font-mono text-[0.65rem] tabular-nums text-muted-foreground" style={{ top: pxOf(hour * 60) }}>
                {clockOf(hour * 60)}
              </span>
            ))}
          </div>

          {days.map((day, index) => {
            const parts = (spans: readonly { start: string; end: string }[]) => spans.flatMap((window) => clipToDay(spanOf(window), day) ?? []);
            const open = shown ? parts(shown.open) : [];
            const blocks = shown ? shown.busy.filter((busy) => busy.kind === BusyKind.Block).flatMap((busy) => (clipToDay(spanOf(busy), day) ? [busy] : [])) : [];
            const preview = drag?.day === index && drag.moved ? dragSpan(day, drag.from, drag.to) : null;
            const previewPart = preview && clipToDay({ start: preview.start.getTime(), end: preview.end.getTime() }, day);
            const nowAt = sameDay(day, now) ? clipToDay({ start: now.getTime(), end: now.getTime() + 1 }, day) : null;
            return (
              <div
                key={day.toISOString()}
                className={cn("relative cursor-crosshair border-l", shown && "bg-muted-foreground/[0.07]")}
                onPointerDown={(event) => onDown(event, index)}
                onPointerMove={(event) => onMove(event, index)}
                onPointerUp={() => onUp(index)}
                onPointerCancel={() => setDragging(null)}
                onDoubleClick={(event) => {
                  if (isOn(event)) return;
                  onPlan(atMinutes(day, Math.floor(minuteAt(event) / SNAP_MINUTES) * SNAP_MINUTES));
                }}
              >
                {open.map((part) => (
                  <div key={`open-${part.from}`} className="pointer-events-none absolute inset-x-0 bg-background" style={{ top: pxOf(part.from), height: pxOf(part.to - part.from) }} />
                ))}
                {blocks.map((busy) => {
                  const part = clipToDay(spanOf(busy), day)!;
                  return (
                    <div
                      key={`block-${busy.block?.id ?? busy.start}`}
                      className={cn("pointer-events-none absolute inset-x-0 opacity-40", BUSY_CLASS[BusyKind.Block])}
                      style={{ top: pxOf(part.from), height: pxOf(part.to - part.from) }}
                      title={busyTitle(busy)}
                    />
                  );
                })}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ backgroundImage: "linear-gradient(to bottom, var(--color-border) 1px, transparent 1px)", backgroundSize: `100% ${HOUR_PX}px` }}
                />

                {placed[index]!.map(({ item, from, to, column, columns: count }) => {
                  const height = Math.max(pxOf(to - from) - 2, MIN_ITEM_PX);
                  return (
                    <div
                      key={item.key}
                      data-calendar-item
                      className="absolute z-10 cursor-default p-px"
                      style={{ top: pxOf(from) + 1, height, left: `${(column / count) * 100}%`, width: `${100 / count}%` }}
                    >
                      <ItemBlock item={item} tall={height >= TALL_PX} onBook={onBook} />
                    </div>
                  );
                })}

                {previewPart && (
                  <div
                    className="pointer-events-none absolute inset-x-0.5 z-20 rounded-md border border-primary bg-primary/20 px-1.5 py-0.5 text-[0.7rem] font-medium text-primary shadow-sm"
                    style={{ top: pxOf(previewPart.from), height: Math.max(pxOf(previewPart.to - previewPart.from), 14) }}
                  >
                    {rangeText(preview!.start, preview!.end)}
                  </div>
                )}

                {nowAt && (
                  <div className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: pxOf(nowAt.from) }}>
                    <span className="-ml-1 size-2 rounded-full bg-primary" />
                    <span className="h-px flex-1 bg-primary" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
