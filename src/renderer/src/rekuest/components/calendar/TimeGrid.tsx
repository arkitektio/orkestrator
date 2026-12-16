import type { ScreenBox } from "@/core/dialogs/DialogProvider";
import { cn } from "@/core/util/utils";
import { type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { atMinutes, dateKey, dragSpan, openFrom, pastMinutes, placeInColumns } from "./calendarView";
import { DAY_MINUTES, SNAP_MINUTES, type Span, clipToDay, clockOf, rangeText, sameDay } from "./scheduleTime";

/** What a calendar grid draws: anything with a key and a span. */
export type GridItem = { key: string; span: Span };

const HOUR_PX = 48;
/** The shortest a thing is drawn, so its name still shows. */
const MIN_ITEM_PX = 22;
/** Tall enough for a third line (a flag, a booking). */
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

/** Where `span` stands in a day's column on screen: what a plan floats beside. */
const boxOf = (column: Element, day: Date, span: { start: Date; end: Date }): ScreenBox => {
  const rect = column.getBoundingClientRect();
  const part = clipToDay({ start: span.start.getTime(), end: span.end.getTime() }, day) ?? { from: 0, to: 0 };
  const y = (minutes: number) => (minutes / DAY_MINUTES) * rect.height;
  return { x: rect.left, y: rect.top + y(part.from), width: rect.width, height: Math.max(y(part.to - part.from), 14) };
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
 * double-clicking plans from that time. Time gone by is greyed and plans
 * nothing: a drag stops at now, and a plan starts at the next step. `backdrop` draws behind a day's items
 * (opening hours, blocks); `shaded` greys the day where the backdrop does not
 * open it.
 */
export const TimeGrid = <T extends GridItem>({
  days,
  items,
  renderItem,
  backdrop,
  shaded,
  onPlan,
  onOpenDay,
  pending,
  dayExtra,
}: {
  days: readonly Date[];
  items: readonly T[];
  /** An item as a block; `tall` says whether a third line fits. */
  renderItem: (item: T, tall: boolean) => ReactNode;
  backdrop?: (day: Date) => ReactNode;
  shaded?: boolean;
  /** Without it, the grid only shows: no drag, no double-click. */
  onPlan?: (start: Date, end?: Date, at?: ScreenBox) => void;
  /** A stretch being planned (its panel open): drawn like a drag. */
  pending?: { start: Date; end: Date } | null;
  onOpenDay?: (day: Date) => void;
  /** Beside a day's header (its runs). */
  dayExtra?: (day: Date) => ReactNode;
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

  const columns = `3.5rem repeat(${days.length}, minmax(0, 1fr))`;
  const isOn = (event: ReactMouseEvent) => !!(event.target as HTMLElement).closest("[data-calendar-item]");

  // Whether a press at `minute` on day `index` is in time gone by, where nothing is planned.
  const isPast = (index: number, minute: number) => minute < pastMinutes(days[index]!, new Date()) || openFrom(days[index]!, new Date()) >= DAY_MINUTES;

  const onDown = (event: ReactPointerEvent<HTMLDivElement>, index: number) => {
    if (!onPlan || event.button !== 0 || isOn(event)) return;
    const minute = minuteAt(event);
    if (isPast(index, minute)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging({ day: index, from: minute, to: minute, y: event.clientY, moved: false });
  };
  const onMove = (event: ReactPointerEvent<HTMLDivElement>, index: number) => {
    const current = dragRef.current;
    if (!current || current.day !== index) return;
    // Near the scroller's edge the day scrolls on, so a drag can run past what shows.
    const box = scroller.current?.getBoundingClientRect();
    if (box && event.clientY < box.top + 56) scroller.current!.scrollBy(0, -12);
    else if (box && event.clientY > box.bottom - 24) scroller.current!.scrollBy(0, 12);
    // Dragged up past now, the stretch stops at now.
    const to = Math.max(minuteAt(event), pastMinutes(days[index]!, new Date()));
    setDragging({ ...current, to, moved: current.moved || Math.abs(event.clientY - current.y) > DRAG_PX });
  };
  const onUp = (event: ReactPointerEvent<HTMLDivElement>, index: number) => {
    const current = dragRef.current;
    setDragging(null);
    if (!current?.moved || current.day !== index) return;
    const span = dragSpan(days[index]!, current.from, current.to, SNAP_MINUTES, openFrom(days[index]!, new Date()));
    onPlan?.(span.start, span.end, boxOf(event.currentTarget, days[index]!, span));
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
            return (
              <div key={day.toISOString()} className="relative flex items-center justify-center border-l">
                {onOpenDay && days.length > 1 ? (
                  <button
                    type="button"
                    className="flex flex-1 items-center justify-center gap-1.5 py-1.5 hover:bg-muted/50"
                    title={`Open ${day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}`}
                    onClick={() => onOpenDay(day)}
                  >
                    {label}
                  </button>
                ) : (
                  <div className="flex flex-1 items-center justify-center gap-1.5 py-1.5">{label}</div>
                )}
                {dayExtra && <div className="absolute right-1 top-1/2 -translate-y-1/2">{dayExtra(day)}</div>}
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
            const preview = drag?.day === index && drag.moved ? dragSpan(day, drag.from, drag.to, SNAP_MINUTES, openFrom(day, now)) : !drag && pending ? pending : null;
            const past = onPlan ? pastMinutes(day, now) : 0;
            const previewPart = preview && clipToDay({ start: preview.start.getTime(), end: preview.end.getTime() }, day);
            const nowAt = sameDay(day, now) ? clipToDay({ start: now.getTime(), end: now.getTime() + 1 }, day) : null;
            return (
              <div
                key={day.toISOString()}
                className={cn("relative border-l", onPlan && "cursor-crosshair", shaded && "bg-muted-foreground/[0.07]")}
                onPointerDown={(event) => onDown(event, index)}
                onPointerMove={(event) => onMove(event, index)}
                onPointerUp={(event) => onUp(event, index)}
                onPointerCancel={() => setDragging(null)}
                onDoubleClick={(event) => {
                  const minute = minuteAt(event);
                  if (!onPlan || isOn(event) || isPast(index, minute)) return;
                  const start = atMinutes(day, Math.max(openFrom(day, new Date()), Math.floor(minute / SNAP_MINUTES) * SNAP_MINUTES));
                  onPlan(start, undefined, boxOf(event.currentTarget, day, { start, end: new Date(start.getTime() + 60 * 60_000) }));
                }}
              >
                {backdrop?.(day)}
                {past > 0 && <div className="absolute inset-x-0 top-0 cursor-not-allowed bg-muted-foreground/[0.06]" style={{ height: pxOf(past) }} />}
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
                      {renderItem(item, height >= TALL_PX)}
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
