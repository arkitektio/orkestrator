import type { ScreenBox } from "@/core/dialogs/DialogProvider";
import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { cn } from "@/core/util/utils";
import { AgentKind, type PlannableAgentFragment, type PlannableAgentsQuery, usePlannableAgentsQuery } from "@/rekuest/api/graphql";
import { Arkitekt } from "@/core/connection/arkitekt/host";
import { AppWindow, ChevronLeft, ChevronRight, FlaskConical, User } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Doer } from "./CalendarItems";
import { DoerAvatar } from "./PeoplePicker";
import { MINUTE_MS, fromLocalInput, toLocalInput } from "./scheduleTime";
import { RemindPicker } from "./RemindPicker";

type For = "person" | "app";

/** The people, then the apps (the apps list may hold people too). */
export const plannable = (data: PlannableAgentsQuery | undefined): PlannableAgentFragment[] => [
  ...(data?.people ?? []),
  ...(data?.apps ?? []).filter((agent) => agent.kind !== AgentKind.Human),
];

const isPerson = (agent: Pick<PlannableAgentFragment, "kind">) => agent.kind === AgentKind.Human;

/** One choice in the dialog's list: a title, a line under it, and an arrow. */
const Choice = ({ onClick, disabled, children, hint, icon }: { onClick: () => void; disabled?: boolean; children: ReactNode; hint?: ReactNode; icon?: ReactNode }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors hover:bg-muted/60 disabled:pointer-events-none disabled:opacity-50"
  >
    {icon && <span className="text-muted-foreground">{icon}</span>}
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate text-sm">{children}</span>
      {hint && <span className="truncate text-xs text-muted-foreground">{hint}</span>}
    </span>
    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
  </button>
);

/**
 * Plan a task on the calendar: when and for how long, then a task for a person or for an app,
 * then which one, then what of theirs. The assign form follows, for its arguments; the task
 * waits until its time.
 */
export const PlanDialog = (props: {
  start?: string;
  end?: string;
  agent?: string;
  /** Floating beside a selection: the protocol form floats there too, and `onGone` goes on with it. */
  at?: ScreenBox;
  onGone?: () => void;
}) => {
  const { openDialog, openFloating } = useDialog();
  const { data } = usePlannableAgentsQuery();
  // Protocols are mikro's: offered only while it is up.
  const mikro = Arkitekt.useModuleState("mikro")?.status === "ready";
  // Without a time: the next quarter hour.
  const [start, setStart] = useState(() =>
    toLocalInput(props.start ? new Date(props.start) : new Date(Math.ceil(Date.now() / (15 * MINUTE_MS)) * 15 * MINUTE_MS)),
  );
  const [minutes, setMinutes] = useState(() =>
    props.start && props.end ? Math.max(15, Math.round((Date.parse(props.end) - Date.parse(props.start)) / MINUTE_MS)) : 60,
  );
  const [remind, setRemind] = useState<number | null>(null);
  const [forWhom, setForWhom] = useState<For | null>(null);
  const [agent, setAgent] = useState<string | undefined>(props.agent);

  // A blocked agent takes no work, and one without actions has nothing to plan.
  const agents = useMemo(
    () =>
      plannable(data).filter((candidate) => !candidate.blocked && candidate.implementations.length > 0),
    [data],
  );
  const chosen = agents.find((candidate) => candidate.id === agent);
  const shown = forWhom ? agents.filter((candidate) => isPerson(candidate) === (forWhom === "person")) : [];
  const at = fromLocalInput(start);
  // A plan waits for its time, so it cannot start in the past (a minute's grace for the time it took to pick).
  const passed = !!at && at.getTime() < Date.now() - MINUTE_MS;
  const ready = !!at && !passed;

  const plan = (implementation: string) => {
    if (!ready) return;
    openDialog("assign", {
      target: { implementation },
      bloks: false,
      prefillLatest: false,
      submitLabel: "Plan",
      schedule: { notBefore: at.toISOString(), durationSeconds: minutes * 60, remindBeforeSeconds: remind },
    });
  };
  const back = () => (chosen ? setAgent(undefined) : setForWhom(null));

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>Plan</DialogTitle>
        <DialogDescription>A task that waits for its time: it shows on the calendar, and is handed over when it is due.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-[1fr_8rem] gap-3">
        <div className="space-y-1">
          <Label htmlFor="plan-start">When</Label>
          <Input
            id="plan-start"
            type="datetime-local"
            value={start}
            min={toLocalInput(new Date())}
            aria-invalid={passed || undefined}
            onChange={(event) => setStart(event.target.value)}
          />
          {passed && <p className="text-xs text-destructive">That time has passed: pick a later one.</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="plan-minutes">Minutes</Label>
          <Input id="plan-minutes" type="number" min={1} value={minutes} onChange={(event) => setMinutes(Math.max(1, Number(event.target.value) || 1))} />
        </div>
      </div>
      <RemindPicker id="plan-remind" value={remind} onChange={setRemind} />

      {(forWhom || chosen) && (
        <Button variant="ghost" size="sm" className="-ml-2 h-7 gap-1 px-2 text-xs text-muted-foreground" onClick={back}>
          <ChevronLeft className="size-3.5" />
          {chosen ? (isPerson(chosen) ? "Other people" : "Other apps") : "A person or an app"}
        </Button>
      )}

      <div className={cn("flex max-h-80 flex-col gap-1.5 overflow-auto", !ready && "pointer-events-none opacity-50")}>
        {chosen ? (
          <>
            <Label className="text-muted-foreground">
              What should <Doer agent={chosen} /> do?
            </Label>
            {chosen.implementations.map((implementation) => (
              <Choice key={implementation.id} onClick={() => plan(implementation.id)} hint={implementation.action.description}>
                {implementation.action.name}
              </Choice>
            ))}
          </>
        ) : forWhom ? (
          <>
            <Label className="text-muted-foreground">{forWhom === "person" ? "Who?" : "Which app?"}</Label>
            {shown.map((candidate) => (
              <Choice
                key={candidate.id}
                icon={<DoerAvatar agent={candidate} />}
                onClick={() => setAgent(candidate.id)}
                hint={`${candidate.implementations.length} ${candidate.implementations.length === 1 ? "thing" : "things"} to do${forWhom === "app" && !candidate.active ? " · offline now" : ""}`}
              >
                <Doer agent={candidate} />
              </Choice>
            ))}
            {data && shown.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {forWhom === "person" ? "Nobody yet: people appear once they have opened their inbox." : "No app with actions is registered."}
              </p>
            )}
          </>
        ) : (
          <>
            {mikro && (
              <Choice
                icon={<FlaskConical className="size-4" />}
                hint="Someone does a protocol, maybe on a setup (booked for the time)"
                onClick={() => {
                  if (!ready) return;
                  const span = at ? { start: at.toISOString(), end: new Date(at.getTime() + minutes * MINUTE_MS).toISOString() } : {};
                  if (props.at) openFloating("planprotocol", span, { at: props.at, onClose: props.onGone });
                  else openDialog("planprotocol", span);
                }}
              >
                Perform a protocol
              </Choice>
            )}
            <Choice icon={<User className="size-4" />} hint="Someone in the lab does it: it lands in their inbox when it is due" onClick={() => setForWhom("person")}>
              A task for a person
            </Choice>
            <Choice icon={<AppWindow className="size-4" />} hint="An app runs it when it is due (it may be offline now)" onClick={() => setForWhom("app")}>
              A task for an app
            </Choice>
          </>
        )}
      </div>
    </div>
  );
};
