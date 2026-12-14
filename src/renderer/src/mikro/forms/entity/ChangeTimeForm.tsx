import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { cn } from "@/core/util/utils";
import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { useGetEntityQuery, useUpdateEventMutation } from "../../api/graphql";
import { EventCalendar } from "../../components/entity/EventCalendar";
import { bornAt } from "../../components/entity/EntityTimeline";
import { ancestorsOf } from "../../components/entity/entityFacts";
import { clockOf, type CalendarMark, dayKey, lineMarks, monthOf, withClock, withDay } from "../../components/entity/calendarDays";

type Picking = "start" | "end";

/**
 * One end of the event's time: which one the calendar picks for (click to choose), the day, its
 * clock, and a clear (an unknown start; no end: a moment).
 */
const TimeSlot = ({
  label,
  value,
  active,
  empty,
  onActivate,
  onChange,
}: {
  label: string;
  value: Date | null;
  active: boolean;
  empty: string;
  onActivate: () => void;
  onChange: (value: Date | null) => void;
}) => (
  <div
    role="button"
    tabIndex={0}
    onClick={onActivate}
    onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && onActivate()}
    className={cn(
      "flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
      active ? "border-primary/60 bg-primary/5" : "border-border/60 hover:bg-muted/40",
    )}
  >
    <span className="w-10 shrink-0 text-xs text-muted-foreground">{label}</span>
    {value ? (
      <>
        <span className="font-mono text-xs tabular-nums">{dayKey(value)}</span>
        <input
          type="time"
          value={clockOf(value)}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => event.target.value && onChange(withClock(value, event.target.value))}
          className="rounded border border-border/60 bg-transparent px-1 font-mono text-xs tabular-nums"
          aria-label={`${label} time`}
        />
        <span className="flex-1" />
        <button
          type="button"
          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          title={`Clear: ${empty}`}
          onClick={(event) => {
            event.stopPropagation();
            onChange(null);
          }}
        >
          <X className="size-3.5" />
        </button>
      </>
    ) : (
      <span className="text-xs text-muted-foreground">{active ? "pick a day below" : empty}</span>
    )}
  </div>
);

/**
 * Move an event in time on a calendar of a month: the other events of `entity` (and of its
 * lineage, up to where it was made) are on their days, so the new day is picked among them.
 * Without an entity, the calendar shows only this event. A measurement's data reads the new time.
 */
export const ChangeEventTimeForm = ({
  event,
  revision,
  start,
  end,
  entity,
}: {
  event: string;
  revision?: number;
  start?: string | null;
  end?: string | null;
  /** Whose story it is moved in: their other events are shown on the calendar. */
  entity?: string;
}) => {
  const [update] = useUpdateEventMutation({ refetchQueries: ["GetEvents", "GetEvent", "GetEntity", "GetInstanceMentions"] });
  const { data } = useGetEntityQuery({ variables: { id: entity ?? "" }, skip: !entity });
  const [from, setFrom] = useState<Date | null>(start ? new Date(start) : null);
  const [until, setUntil] = useState<Date | null>(end ? new Date(end) : null);
  const [picking, setPicking] = useState<Picking>("start");
  const [month, setMonth] = useState(() => monthOf(start ? new Date(start) : new Date()));

  const known = data?.entity;
  const born = known ? bornAt(known.history, known.id) : null;
  const marks = useMemo((): CalendarMark[] => {
    const line = known
      ? lineMarks({
          entityId: known.id,
          ancestors: new Set(ancestorsOf(known).map((ancestor) => ancestor.id)),
          history: known.history,
          measurements: known.measurements,
        })
      : [];
    // The event being moved sits on the day it is being moved to.
    const own = line.find((mark) => mark.id === event);
    const rest = line.filter((mark) => mark.id !== event);
    return from ? [...rest, { id: event, start: from.toISOString(), name: own?.name ?? "This event", own: true, measurement: !!own?.measurement }] : rest;
  }, [known, event, from]);

  const pick = (day: Date) => {
    if (picking === "start") {
      setFrom(withDay(day, from));
      // An end is picked next only when there is one to move.
      if (until) setPicking("end");
    } else {
      setUntil(withDay(day, until ?? from));
      setPicking("start");
    }
  };

  const { submit, submitting } = useDialogSubmit(
    async () => {
      if (from && until && until < from) throw new Error("It can't end before it starts.");
      return update({
        variables: { input: { id: event, revision, start: from ? from.toISOString() : null, end: until ? until.toISOString() : null } },
      });
    },
    { errorTitle: "Couldn't change the time" },
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>Change time</DialogTitle>
        <DialogDescription>
          Pick its day among {known ? `${known.name}'s` : "the"} other events; the rest stays as it was and its history keeps the old time.
        </DialogDescription>
      </DialogHeader>
      <DialogForm
        onSubmit={(formEvent) => {
          formEvent.preventDefault();
          void submit();
        }}
      >
        <DialogBody className="flex flex-col gap-3">
          <div className="flex w-[40rem] max-w-full gap-2">
            <TimeSlot label="Start" value={from} active={picking === "start"} empty="unknown" onActivate={() => setPicking("start")} onChange={setFrom} />
            <TimeSlot label="End" value={until} active={picking === "end"} empty="a moment, no end" onActivate={() => setPicking("end")} onChange={setUntil} />
          </div>
          <EventCalendar month={month} onMonth={setMonth} marks={marks} editing={event} start={from} end={until} born={born} onPick={pick} />
          <div className="flex w-[40rem] max-w-full flex-wrap items-center gap-x-3 gap-y-1 text-[0.7rem] text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="h-3 w-4 rounded bg-primary/20" /> this event
            </span>
            {entity && (
              <>
                <span className="flex items-center gap-1">
                  <span className="h-3 w-4 rounded bg-muted" /> its own
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-3 w-4 rounded border border-dashed border-muted-foreground/40" /> what it came from
                </span>
                {born && <span>shaded: before it was made</span>}
              </>
            )}
            <span className="flex-1" />
            {start && (
              <button type="button" className="hover:text-foreground hover:underline" onClick={() => setMonth(monthOf(new Date(start)))}>
                Its old day
              </button>
            )}
            <button type="button" className="hover:text-foreground hover:underline" onClick={() => setMonth(monthOf(new Date()))}>
              Today
            </button>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Change time
          </Button>
        </DialogFooter>
      </DialogForm>
    </>
  );
};
