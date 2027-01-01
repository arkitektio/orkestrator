import {
  ListMessageFragment,
  RoomFragment,
  StructureInput,
  useSendMessageMutation,
} from "@/alpaka/api/graphql";
import {
  firstMessageAttachments,
  roomTalkingAbout,
  toStructureInputs,
} from "@/alpaka/roomTalkingAbout";
import { KabinetGuard } from "@/kabinet/api/hooks";
import { useRekuest } from "@/rekuest/api/hooks";
import { buildAssignInput, canTakeWork } from "@/rekuest/assign";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { followTracked, trackTask } from "@/rekuest/lib/taskTracker";
import { useRekuestSession } from "@/rekuest/session/hooks";
import { useSelf } from "@/core/connection/useSelf";
import { useDialog } from "@/core/dialogs/registry";
import { useSmartDrop } from "@/core/smart/hooks";
import {
  Ban,
  Bot,
  Check,
  ChevronDown,
  Cpu,
  Download,
  MessageSquareText,
  PackagePlus,
} from "lucide-react";
import { Card } from "@/core/ui/card";
import { ChatList } from "./chat-list";
import { useState, useMemo, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Form } from "@/core/ui/form";
import { ArgsContainer } from "@arkitektio/bsx/ports/widgets/ArgsContainer";
import { useWidgetRegistry } from "@arkitektio/bsx/ports/engine/WidgetsContext";
import { usePortForm } from "@arkitektio/bsx/ports/engine/usePortForm";
import { submittedDataToRekuestFormat } from "@arkitektio/bsx/ports/engine/utils";
import { Button } from "@/core/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/core/ui/popover";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/core/ui/command";
import {
  useAllActionsQuery,
  useReplyerActionsQuery,
  useDetailActionQuery,
  DemandKind,
  PortKind,
  TaskDocument,
  TaskQuery,
  TaskQueryVariables,
  useCancelMutation,
} from "@/rekuest/api/graphql";
import {
  useAllPrimaryDefinitionsQuery,
  SmartDefinitionFragment,
  PortKind as KabinetPortKind,
} from "@/kabinet/api/graphql";
import { useHashActionWithProgress } from "@/rekuest/hooks/useHashActionWithProgress";
import { KabinetDefinition } from "@/core/linkers";
import { useAssignWithCallback } from "@/rekuest/hooks/useAssign";
import { useTasks } from "@/rekuest/hooks/useTasks";
import {
  ActiveTask,
  DISMISS_AFTER_MS,
  adoptTask,
  applyTaskEvent,
  bindTask,
  failTask,
  isLive,
  isSettled,
  settleFromTasks,
  startTask,
} from "./activeTasks";
import {
  confirmPending,
  dropPending,
  settlePending,
  startPending,
  type PendingMessage,
} from "./pendingMessages";
import type { SendMode } from "./chat-bottombar";
import { turnsToAdopt, useRoomTurns } from "./roomTurns";
import { reportError, toast } from "@/core/notify";
import { v4 as uuidv4 } from "uuid";
import { assignErrorMessage } from "@/rekuest/lib/assignError";
import {
  AutoModeToggle,
  rememberAutoMode,
  useAutoMode,
} from "@/rekuest/components/AutoModeToggle";
import {
  GENERIC_REPLYER_FILTER,
  replyerSubject,
  specificReplyerFilter,
  splitReplyers,
  subjectArgKey,
  subjectWire,
} from "./replyerSubject";
import {
  firstReplyerSelection,
  implementationAgentName,
  implementationApp,
  orderedImplementations,
  replyerAssignTarget,
  replyerMatches,
  type ReplyerChoice,
  type ReplyerImplementation,
  type ReplyerSelection,
} from "./replyerTargets";

/** How long after a message lands a still-spinning pill re-checks its task. */
const RECHECK_AFTER_MESSAGE_MS = 5000;

type InstallAction = {
  id: string;
  hash: string;
  name: string;
  description?: string | null;
};

const InstallReplyerDefinitionButton = (props: {
  definition: SmartDefinitionFragment;
  action: InstallAction;
  onInstalled?: () => void;
}) => {
  const client = useRekuest();
  const { assign, progress, installed } = useHashActionWithProgress({
    hash: props.action.hash,
    onDone: () => {
      void client.refetchQueries({ include: ["AllActions"] });
      props.onInstalled?.();
    },
  });

  return (
    <CommandItem
      value={`install-replyer-${props.definition.id}-${props.action.id}`}
      onSelect={() => {
        void assign({
          definition: {
            object: props.definition.id,
            __identifier: KabinetDefinition.identifier,
          },
        });
      }}
      disabled={!installed}
      style={{
        backgroundSize: `${progress || 0}% 100%`,
        backgroundImage: `linear-gradient(to right, #10b981 ${progress}%, #10b981 ${progress}%)`,
        backgroundRepeat: "no-repeat",
        backgroundPosition: "left center",
      }}
      className="flex items-center gap-2"
    >
      <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm">{props.definition.name}</span>
        {props.definition.description && (
          <span className="truncate text-xs text-muted-foreground">
            {props.definition.description}
          </span>
        )}
      </div>
    </CommandItem>
  );
};

const InstallReplyerSection = (props: {
  search: string;
  onInstalled?: () => void;
}) => {
  const { data: enginesData } = useAllActionsQuery({
    variables: {
      filters: {
        demands: [
          {
            kind: DemandKind.Args,
            matches: [
              { at: 0, kind: PortKind.Structure, identifier: "@kabinet/definition" },
            ],
          },
          {
            kind: DemandKind.Returns,
            matches: [
              { at: 0, kind: PortKind.Structure, identifier: "@kabinet/pod" },
            ],
          },
        ],
      },
    },
    fetchPolicy: "cache-first",
  });

  const { data: definitionsData } = useAllPrimaryDefinitionsQuery({
    variables: {
      filters: {
        demands: [
          {
            kind: DemandKind.Args,
            matches: [{ kind: KabinetPortKind.Structure, identifier: "@alpaka/message" }],
          },
          {
            kind: DemandKind.Returns,
            matches: [{ kind: KabinetPortKind.Structure, identifier: "@alpaka/message" }],
          },
        ],
        search: props.search !== "" ? props.search : undefined,
      },
      pagination: { limit: 20 },
    },
    fetchPolicy: "cache-and-network",
  });

  const engines = enginesData?.actions ?? [];
  const definitions = definitionsData?.definitions ?? [];

  if (engines.length === 0) {
    return (
      <div className="px-3 py-3 text-center text-xs text-muted-foreground">
        No install engine available
      </div>
    );
  }

  if (definitions.length === 0) {
    return (
      <div className="px-3 py-3 text-center text-xs text-muted-foreground">
        No installable replyers found
      </div>
    );
  }

  return (
    <CommandGroup heading="Install Replyer">
      {definitions.map((definition) =>
        engines.map((engine) => (
          <InstallReplyerDefinitionButton
            key={`${definition.id}-${engine.id}`}
            definition={definition}
            action={engine as InstallAction}
            onInstalled={props.onInstalled}
          />
        ))
      )}
    </CommandGroup>
  );
};

type ReplyerAction = ReplyerChoice;

/** The device an implementation's agent runs on, by lok's name for it. */
const ImplementationDevice = ({ implementation }: { implementation: ReplyerImplementation }) =>
  implementation.agent.device ? (
    <StructureDisplay
      identifier="@lok/device"
      by="nodeId"
      id={implementation.agent.device.deviceId}
      variant="inline"
      fallback={<span className="italic">unnamed device</span>}
    />
  ) : null;

/** Which app answers and where: `app vX · agent · device`, and whether it can now. */
const ImplementationWhere = ({ implementation }: { implementation: ReplyerImplementation }) => {
  const live = canTakeWork(implementation.agent);
  const agentName = implementationAgentName(implementation);
  return (
    <span className="flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${live ? "bg-primary" : "bg-muted-foreground/40"}`}
        aria-label={live ? "online" : "offline"}
      />
      <span className="truncate font-mono" title={implementation.interface}>
        {implementationApp(implementation)}
      </span>
      {agentName && (
        <>
          <span aria-hidden>·</span>
          <span className="truncate">{agentName}</span>
        </>
      )}
      {implementation.agent.device && (
        <>
          <span aria-hidden>·</span>
          <span className="flex min-w-0 items-center gap-0.5 truncate">
            <Cpu className="h-3 w-3 shrink-0" />
            <ImplementationDevice implementation={implementation} />
          </span>
        </>
      )}
      {!live && (
        <span className="shrink-0 rounded border border-border/60 px-1 text-[10px] leading-4">
          offline
        </span>
      )}
    </span>
  );
};

const ReplyerControl = (props: {
  /** Replyers that also take the structure the room is about, listed first. */
  specificActions: ReplyerAction[];
  /** That structure's identifier, for the group's heading. */
  subjectIdentifier?: string;
  actions: ReplyerAction[];
  selection: ReplyerSelection | null;
  onSelect: (selection: ReplyerSelection | null) => void;
  action: any;
  form: any;
  registry: any;
  hiddenArgs: Record<string, boolean>;
  hasPriorTask: boolean;
}) => {
  const {
    specificActions,
    subjectIdentifier,
    actions,
    selection,
    onSelect,
    action,
    form,
    registry,
    hiddenArgs,
    hasPriorTask,
  } = props;
  const selectedActionId = selection?.action ?? "none";

  const [pickerOpen, setPickerOpen] = useState(false);
  const [argsOpen, setArgsOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selected =
    specificActions.find((a) => a.id === selectedActionId) ??
    actions.find((a) => a.id === selectedActionId);
  const selectedImplementation = selected?.implementations.find(
    (implementation) => implementation.id === selection?.implementation,
  );
  const matching = (list: ReplyerAction[]) => list.filter((a) => replyerMatches(a, search));
  const filtered = matching(actions);
  const filteredSpecific = matching(specificActions);

  const pick = (next: ReplyerSelection | null) => {
    onSelect(next);
    setPickerOpen(false);
  };

  const implementationItem = (
    act: ReplyerAction,
    implementation: ReplyerImplementation,
    withName: boolean,
  ) => {
    const isSelected =
      selectedActionId === act.id && selection?.implementation === implementation.id;
    return (
      <CommandItem
        key={`${act.id}:${implementation.id}`}
        value={`${act.id}:${implementation.id}`}
        // An agent that cannot take work now is shown, not offered.
        disabled={!canTakeWork(implementation.agent)}
        onSelect={() => pick({ action: act.id, implementation: implementation.id })}
        className={`flex items-center gap-2 ${withName ? "" : "pl-8"}`}
      >
        {withName && <MessageSquareText className="h-4 w-4 shrink-0 text-muted-foreground" />}
        <span className="flex min-w-0 flex-1 flex-col">
          {withName && <span className="truncate text-sm">{act.name}</span>}
          <ImplementationWhere implementation={implementation} />
        </span>
        {isSelected && <Check className="h-4 w-4 shrink-0" />}
      </CommandItem>
    );
  };

  // One row per implementation: the app that answers, and where it runs. A
  // replyer with several heads its rows with its name.
  const replyerItems = (act: ReplyerAction) => {
    const implementations = orderedImplementations(act);
    if (implementations.length === 0) {
      return (
        <CommandItem
          key={act.id}
          value={act.id}
          disabled
          className="flex items-center gap-2"
        >
          <MessageSquareText className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm">{act.name}</span>
            <span className="text-[11px] text-muted-foreground">No app implements it</span>
          </span>
        </CommandItem>
      );
    }
    if (implementations.length === 1) {
      return implementationItem(act, implementations[0], true);
    }
    return (
      <div key={act.id} className="flex flex-col">
        <div className="flex items-center gap-2 px-2 pt-1.5 pb-0.5 text-sm">
          <MessageSquareText className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="flex-1 truncate">{act.name}</span>
          <span className="text-[11px] text-muted-foreground">
            {implementations.length} apps
          </span>
        </div>
        {implementations.map((implementation) => implementationItem(act, implementation, false))}
      </div>
    );
  };

  const visibleArgs = useMemo(
    () => ((action?.args ?? []) as any[]).filter((arg) => !hiddenArgs[arg.key]),
    [action, hiddenArgs]
  );
  const hasArgs = selectedActionId !== "none" && action && visibleArgs.length > 0;

  // Pop the args out automatically the first time a replyer with required args
  // is selected and there's no prior task to reuse.
  useEffect(() => {
    if (hasArgs && !hasPriorTask) {
      setArgsOpen(true);
    }
  }, [hasArgs, hasPriorTask, action?.id]);

  return (
    <div className="flex min-w-0 items-center gap-1">
      <Popover
        open={pickerOpen}
        onOpenChange={(open) => {
          setPickerOpen(open);
          if (!open) setSearch("");
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 min-w-0 gap-1.5 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <Bot className="h-4 w-4 shrink-0" />
            <span
              className="max-w-[200px] truncate"
              title={
                selectedImplementation
                  ? `${selected?.name} — ${implementationApp(selectedImplementation)} on ${selectedImplementation.agent.name}`
                  : undefined
              }
            >
              {selected ? selected.name : "No replyer"}
              {selectedImplementation && (
                <span className="opacity-60">
                  {" · "}
                  {implementationAgentName(selectedImplementation) ??
                    selectedImplementation.agent.app.identifier}
                </span>
              )}
            </span>
            <ChevronDown className="h-3 w-3 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-96 p-0" align="start" side="top">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="Search replyers, apps, agents..."
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              {filteredSpecific.length > 0 && (
                <CommandGroup heading={`For ${subjectIdentifier ?? "this structure"}`}>
                  {filteredSpecific.map(replyerItems)}
                </CommandGroup>
              )}
              <CommandGroup heading="Replyers">
                <CommandItem
                  value="none"
                  onSelect={() => pick(null)}
                  className="flex items-center gap-2"
                >
                  <Ban className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="flex-1 truncate text-sm">No replyer</span>
                  {selectedActionId === "none" && (
                    <Check className="h-4 w-4 shrink-0" />
                  )}
                </CommandItem>
                {filtered.map(replyerItems)}
              </CommandGroup>
              <KabinetGuard fallback={<></>}>
                <CommandSeparator />
                <InstallReplyerSection
                  search={search}
                  onInstalled={() => setPickerOpen(false)}
                />
              </KabinetGuard>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {hasArgs && (
        <Popover open={argsOpen} onOpenChange={setArgsOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <PackagePlus className="h-3.5 w-3.5 shrink-0" />
              Args
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-3" align="start" side="top">
            <div className="mb-2 text-xs font-medium text-muted-foreground">
              {selected?.name ?? "Replyer"} arguments
            </div>
            <Form {...form}>
              <div className="flex flex-col gap-2">
                <ArgsContainer
                  registry={registry}
                  ports={action?.args || []}
                  hidden={hiddenArgs}
                  path={[]}
                />
              </div>
            </Form>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
};

export type { ActiveTask } from "./activeTasks";

/**
 * Settles spinning pills from the cached task list.
 *
 * The event callback is the fast path, and it can miss: it is torn down on the
 * terminal event, so one lost delivery would leave a spinner for good. The task
 * itself cannot be missed — `TaskUpdater` keeps the cached list current whether
 * or not a callback heard the event.
 *
 * Its own component, mounted only while a pill spins: reading the list here
 * rerenders on every task event in the app, which `Chat` should not.
 */
const PillSettler = (props: {
  pills: ActiveTask[];
  onSettle: (settle: (pills: ActiveTask[]) => ActiveTask[]) => void;
}) => {
  const { data } = useTasks();
  const { pills, onSettle } = props;

  useEffect(() => {
    const known = data?.myTasks;
    if (known) onSettle((prev) => settleFromTasks(prev, known));
  }, [data, pills, onSettle]);

  return null;
};

/** The messages of a chat that has no room yet. */
const NO_MESSAGES: ListMessageFragment[] = [];

/** The auto-mode key of a chat that has no room yet: the last new chat's choice. */
const DRAFT_KEY = "draft";

interface ChatProps {
  isMobile: boolean;
  /** The room, or null for a chat that has none yet: the composer is ready,
   *  and the first message sent opens the room through `ensureRoom`. */
  room: RoomFragment | null;
  /** Opens the room this chat sends into. Needed while `room` is null. */
  ensureRoom?: () => Promise<string>;
  /** The room `ensureRoom` opened has its first message (or the send failed):
   *  the surface may show it now. */
  onRoomOpened?: (roomId: string) => void;
  /** What this chat is about, when the surface showing it knows (a model's
   *  chat tab). Attached to the opening message. */
  talkingAbout?: readonly StructureInput[];
}

export function Chat({
  isMobile,
  room,
  ensureRoom,
  onRoomOpened,
  talkingAbout,
}: ChatProps) {
  const messages = room?.messages ?? NO_MESSAGES;
  // The room's subscription delivers the sent message into the room.
  const [send] = useSendMessageMutation();

  // Sent, not delivered back yet. These render as real rows that pulse, so
  // nothing covers the conversation while a message is on its way.
  const [pendingMessages, setPendingMessages] = useState<PendingMessage[]>([]);

  // The replyer picked, and the implementation of it that answers (which app, where).
  const [selection, setSelection] = useState<ReplyerSelection | null>(null);
  const selectedActionId = selection?.action ?? "none";
  // Off, what the replyer asks other actions to do waits for the user's approval.
  const autoMode = useAutoMode(`room:${room?.id ?? DRAFT_KEY}`);
  // Once the user picks a replyer (or none), the picker stops choosing for them.
  const [pickedByHand, setPickedByHand] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [stagedStructures, setStagedStructures] = useState<StructureInput[]>([]);
  const [prefillText, setPrefillText] = useState("");

  useEffect(() => {
    const textParam = searchParams.get("text");
    const prefill = searchParams.get("prefillStructures");

    if (textParam) {
      setPrefillText(textParam);
    }

    if (prefill) {
      try {
        const parsed = JSON.parse(prefill);
        if (Array.isArray(parsed)) {
          setStagedStructures(
            toStructureInputs(
              parsed.map((structure) => ({
                identifier: structure?.identifier,
                id: structure?.object,
              })),
            ),
          );
        }
      } catch (e) {
        console.error("Failed to parse prefillStructures", e);
      }
    }

    if (textParam || prefill) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("text");
      nextParams.delete("prefillStructures");
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // A chat started about something carries it on its opening message. Seeded
  // once per room, so a chip the user removed stays removed; and after the
  // URL prefill above, which stages the same structures and must not double.
  // A room this chat opened itself (its first send) is not seeded again: the
  // opening message already carried what the draft had staged.
  const seededRoomId = useRef<string | null>(null);
  useEffect(() => {
    const key = room?.id ?? DRAFT_KEY;
    if (seededRoomId.current === key) return;
    const adopting = seededRoomId.current === DRAFT_KEY;
    seededRoomId.current = key;
    if (adopting) return;

    const attachments = firstMessageAttachments(
      room ?? { messages: NO_MESSAGES, talkingAbout: [] },
      talkingAbout,
    );
    if (attachments.length === 0) return;

    setStagedStructures((prev) => (prev.length > 0 ? prev : attachments));
  }, [room, talkingAbout]);

  // The structure the conversation is on: replyers that also take one of its
  // kind are listed first, and handed it.
  const about = useMemo(
    () =>
      talkingAbout && talkingAbout.length > 0
        ? talkingAbout
        : room
          ? roomTalkingAbout(room)
          : [],
    [talkingAbout, room],
  );
  const subject = useMemo(
    () => replyerSubject({ staged: stagedStructures, messages, about }),
    [stagedStructures, messages, about],
  );
  const subjectIdentifier = subject?.identifier;

  const { data: actionsData } = useReplyerActionsQuery({
    variables: { filters: GENERIC_REPLYER_FILTER },
  });
  const { data: specificData } = useReplyerActionsQuery({
    variables: { filters: specificReplyerFilter(subjectIdentifier ?? "") },
    skip: !subjectIdentifier,
  });
  const replyers = useMemo(
    () =>
      splitReplyers(
        actionsData?.actions ?? [],
        subjectIdentifier ? (specificData?.actions ?? []) : [],
      ),
    [actionsData, specificData, subjectIdentifier],
  );

  // The most specific replyer is chosen for the user: again whenever the
  // subject changes kind, until they pick one themselves.
  const autoselectedFor = useRef<string | null>(null);
  useEffect(() => {
    if (pickedByHand) return;
    // With a subject, wait for its replyers before falling back to the generic ones.
    if (subjectIdentifier && !specificData) return;
    const first =
      firstReplyerSelection(replyers.specific) ?? firstReplyerSelection(replyers.rest);
    if (!first) return;
    const key = subjectIdentifier ?? "";
    if (autoselectedFor.current === key) return;
    autoselectedFor.current = key;
    setSelection(first);
  }, [replyers, subjectIdentifier, specificData, pickedByHand]);

  const { data: actionDetailData } = useDetailActionQuery({
    variables: {
      id: selectedActionId,
    },
    skip: !selectedActionId || selectedActionId === "none",
  });
  const action = actionDetailData?.action;

  const [activeTasks, setActiveTasks] = useState<ActiveTask[]>([]);

  const { assign } = useAssignWithCallback({
    onDone: (event) => setActiveTasks((prev) => applyTaskEvent(prev, event)),
  });
  const { openDialog } = useDialog();

  // If the subscription itself dropped the terminal event, the cache that
  // `PillSettler` reads is stale too.
  // A message landing while a pill still spins is the cue that its replyer may
  // be finished: ask the server once, a moment later.
  const rekuest = useRekuest();
  const messageCount = messages.length;
  const activeTasksRef = useRef(activeTasks);
  activeTasksRef.current = activeTasks;
  useEffect(() => {
    if (!rekuest) return undefined;

    const timer = setTimeout(() => {
      const spinning = activeTasksRef.current.filter(
        (task) => task.id && !isSettled(task.status),
      );
      spinning.forEach((pill) => {
        void rekuest
          .query<TaskQuery, TaskQueryVariables>({
            query: TaskDocument,
            variables: { id: pill.id },
            fetchPolicy: "network-only",
          })
          .then(({ data }) => {
            const task = data?.task;
            if (task) setActiveTasks((prev) => settleFromTasks(prev, [task]));
          })
          .catch(() => {
            // A failed re-check changes nothing; the pill keeps its cancel button.
          });
      });
    }, RECHECK_AFTER_MESSAGE_MS);

    return () => clearTimeout(timer);
  }, [messageCount, rekuest]);

  // What the replyers did, from their tasks; read again when one the chat follows moves.
  const turns = useRoomTurns(
    messages,
    activeTasks.map((task) => `${task.id}:${task.status}:${task.message ?? ""}`).join("|"),
  );

  // A run of the user's that outlived this view (a reload, another page) gets its
  // pill back: its Stop, and the cards of what it waits for. `followed` remembers
  // every run this chat had a pill for, so a settled one does not come back while
  // the list still has it running.
  const session = useRekuestSession();
  const { userId } = useSelf();
  const followed = useRef(new Set<string>());
  const untracks = useRef<(() => void)[]>([]);
  useEffect(() => {
    activeTasks.forEach((task) => {
      followed.current.add(task.reference);
      if (task.id) followed.current.add(task.id);
    });
    turnsToAdopt(turns, userId, followed.current).forEach((turn) => {
      if (!turn.reference) return;
      const reference = turn.reference;
      followed.current.add(reference);
      setActiveTasks((prev) =>
        adoptTask(prev, { id: turn.id, reference, actionName: turn.action.name }),
      );
      untracks.current.push(
        trackTask(reference, (event) => setActiveTasks((prev) => applyTaskEvent(prev, event))),
      );
      followTracked(session, turn.id, reference);
    });
  }, [activeTasks, turns, userId, session]);
  useEffect(
    () => () => {
      untracks.current.forEach((untrack) => untrack());
      untracks.current = [];
    },
    [],
  );

  // Every settled pill leaves on its own. One timer per pill, started when it
  // settles and left alone after: restarting them on each state change let the
  // progress events of another reply keep a finished pill up indefinitely.
  const dismissTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = dismissTimers.current;

    activeTasks.forEach((task) => {
      if (!isSettled(task.status) || timers.has(task.reference)) return;
      timers.set(
        task.reference,
        setTimeout(() => {
          timers.delete(task.reference);
          setActiveTasks((prev) => prev.filter((p) => p.reference !== task.reference));
        }, DISMISS_AFTER_MS[task.status]),
      );
    });

    timers.forEach((timer, reference) => {
      if (activeTasks.some((task) => task.reference === reference)) return;
      clearTimeout(timer);
      timers.delete(reference);
    });
  }, [activeTasks]);
  useEffect(() => {
    const timers = dismissTimers.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const dismissTask = (reference: string) => {
    setActiveTasks((prev) => prev.filter((ass) => ass.reference !== reference));
  };

  const [cancelAssign] = useCancelMutation();

  const handleCancelTask = async (id: string, _reference: string) => {
    if (!id) return;
    try {
      await cancelAssign({
        variables: {
          input: { task: id },
        },
      });
      toast.success("Cancellation requested");
    } catch (err) {
      reportError(err, "Couldn't cancel the reply");
    }
  };

  /**
   * Assign the selected replyer to a message, with a pill to follow it; a
   * replyer that takes the structure the message is about is handed it.
   */
  const runReplyer = async (messageId: string, about: StructureInput | undefined) => {
    if (!selectedActionId || selectedActionId === "none" || !messageKey || !action) {
      return;
    }

    const rawFormValues = form.getValues();
    const formattedFormValues = submittedDataToRekuestFormat(rawFormValues, action.args as any);

    const assignArgs: Record<string, any> = {
      ...formattedFormValues,
      [messageKey]: {
        __identifier: "@alpaka/message",
        object: messageId,
      },
    };
    const aboutKey = subjectArgKey(action.args, about, messageKey);
    if (aboutKey && about) {
      assignArgs[aboutKey] = subjectWire(about);
    }

    // The implementation picked: the app that answers, where it runs.
    const target = replyerAssignTarget(action, selection?.implementation);
    if (!target) {
      // A stateful replyer with no one agent to name: the assign form says which it runs on,
      // with everything else decided here. Its pill follows the run like a direct one's.
      openDialog("assign", {
        target: { action: action.id },
        args: assignArgs,
        hidden: Object.fromEntries(Object.keys(assignArgs).map((key) => [key, true])),
        prefillLatest: false,
        track: (reference) => {
          setActiveTasks((prev) => startTask(prev, reference, action.name));
          const untrack = trackTask(reference, (event) =>
            setActiveTasks((prev) => applyTaskEvent(prev, event)),
          );
          return () => {
            untrack();
            dismissTask(reference);
          };
        },
        onAssigned: (task, reference) => setActiveTasks((prev) => bindTask(prev, reference, task)),
      });
      return;
    }

    const reference = uuidv4();
    setActiveTasks((prev) => startTask(prev, reference, action.name));

    try {
      const task = await assign(buildAssignInput({
        ...target,
        args: assignArgs,
        reference,
        policy: autoMode.policy,
      }));

      setActiveTasks((prev) => bindTask(prev, reference, task));
    } catch (err) {
      console.error(err);
      // The failed task row in the chat says why; no toast on top of it.
      setActiveTasks((prev) => failTask(prev, reference, assignErrorMessage(err)));
    }
  };

  const handleRereply = async (messageId: string) => {
    if (selectedActionId && selectedActionId !== "none" && messageKey && action) {
      const isValid = await form.trigger();
      if (!isValid) {
        toast.error("Please fill in all required arguments for the selected replyer.");
        return;
      }

      const message = messages.find((candidate) => candidate.id === messageId);
      await runReplyer(messageId, message?.attachedStructures[0] ?? subject);
    }
  };

  const { registry } = useWidgetRegistry();

  const selectedAction = useMemo(() => {
    if (!selectedActionId || selectedActionId === "none") {
      return undefined;
    }
    return (
      replyers.specific.find((act) => act.id === selectedActionId) ??
      replyers.rest.find((act) => act.id === selectedActionId)
    );
  }, [replyers, selectedActionId]);

  const latestTask = selectedAction?.latestTask;

  const messageArg = useMemo(() => {
    return action?.args.find(
      (arg) =>
        arg.kind === PortKind.Structure &&
        arg.identifier === "@alpaka/message"
    );
  }, [action]);
  const messageKey = messageArg?.key;

  // The argument that takes the subject: filled from it and hidden while there
  // is one, left to the user (in Args) while there is not.
  const subjectKey = subjectArgKey(action?.args, subject, messageKey);

  const hiddenArgs = useMemo(() => {
    const hidden: Record<string, boolean> = {};
    if (messageKey) hidden[messageKey] = true;
    if (subjectKey) hidden[subjectKey] = true;
    return hidden;
  }, [messageKey, subjectKey]);

  const formOverwrites = useMemo(() => {
    const overwrites: Record<string, any> = {};

    if (latestTask?.args) {
      Object.assign(overwrites, latestTask.args);
    }

    if (messageKey) {
      overwrites[messageKey] = {
        __identifier: "@alpaka/message",
        object: "dummy",
      };
    }
    // The real one is put in by `runReplyer`; this passes validation.
    if (subjectKey && subject) {
      overwrites[subjectKey] = subjectWire(subject);
    }
    return overwrites;
  }, [messageKey, latestTask, subjectKey, subject]);

  const form = usePortForm({
    ports: (action?.args || []) as any,
    overwrites: formOverwrites,
  });

  const working = activeTasks.filter((task) => isLive(task.status));
  const replies = selectedActionId !== "none";

  const sendMessage = async (text: string, mode?: SendMode) => {
    if (selectedActionId && selectedActionId !== "none") {
      const isValid = await form.trigger();
      if (!isValid) {
        toast.error("Please fill in all required arguments for the selected replyer.");
        return;
      }
    }

    // Queued, the turn starts at once as a task like any other: the replyer lets
    // the one before it in this room finish first.
    if (mode === "stop") {
      await Promise.all(working.map((task) => handleCancelTask(task.id, task.reference)));
    }

    // Staged structures are cleared with the same tick that puts the row in
    // the list: they have moved into the message, and leaving them on the
    // composer would read as "not sent".
    const attached = stagedStructures;
    const localId = uuidv4();
    setPendingMessages((prev) =>
      startPending(prev, localId, text, attached, new Date().toISOString()),
    );
    setStagedStructures([]);

    // A chat without a room opens it now: the room exists from its first
    // message on, never as an empty one nobody wrote in.
    let opened: string | null = null;
    try {
      let roomId = room?.id;
      if (!roomId) {
        if (!ensureRoom) throw new Error("This chat has no room to send into.");
        roomId = await ensureRoom();
        opened = roomId;
        rememberAutoMode(`room:${roomId}`, autoMode.auto);
      }

      const res = await send({
        variables: {
          input: {
            text: text,
            room: roomId,
            agentId: "default",
            attachStructures: attached.length > 0 ? attached : undefined,
          },
        },
      }).finally(() => {
        if (opened) onRoomOpened?.(opened);
      });

      const createdMessage = res.data?.send;

      if (createdMessage) {
        // Accepted — it stops pulsing here and is dropped once the room
        // subscription delivers it.
        setPendingMessages((prev) =>
          confirmPending(prev, localId, createdMessage.id),
        );
        await runReplyer(createdMessage.id, attached[0] ?? subject);
      } else {
        setPendingMessages((prev) => dropPending(prev, localId));
      }
    } catch (error) {
      reportError(error, "Couldn't send the message");
      // The row goes with the failure: the toast is the record, and a ghost
      // that never resolves would read as sent.
      setPendingMessages((prev) => dropPending(prev, localId));
      setStagedStructures(attached);
    }
  };

  const [{ isOver }, drop] = useSmartDrop((structures) => {
    const attachable = toStructureInputs(structures);

    // Alpaka addresses foreign objects by a numeric id; anything else cannot
    // be attached, and dropping it silently would look like a broken drag.
    if (attachable.length < structures.length) {
      toast.error(
        attachable.length === 0
          ? "That cannot be attached to a chat"
          : "Some of those cannot be attached to a chat",
      );
    }

    setStagedStructures((prev) => [...prev, ...attachable]);
  });

  // Sorted once per `messages` identity: this component rerenders on
  // every inbound message, and `createdAt` is ISO-8601 so string comparison
  // orders correctly without allocating two Dates per comparison.
  const sortedMessages = useMemo(
    () =>
      [...messages].sort((a, b) =>
        a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0,
      ),
    [messages],
  );

  // The room caught up: a pending row whose message the list now carries is
  // dropped. `ChatList` already stops rendering it that same frame — this is
  // what keeps the state from growing.
  useEffect(() => {
    setPendingMessages((prev) => settlePending(prev, messages));
  }, [messages]);

  return (
    <div
      className="relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded-[inherit]"
      ref={(node) => {
        drop(node);
      }}
    >
      {isOver && (
        <div className="absolute top-0 left-0 z-50 h-full w-full backdrop-blur-sm">
          <div className="flex items-center justify-center h-full">
            <Card className="p-4">Drop to Add to Chat</Card>
          </div>
        </div>
      )}
      {activeTasks.some((task) => !isSettled(task.status)) && (
        <PillSettler pills={activeTasks} onSettle={setActiveTasks} />
      )}
      <ChatList
        messages={sortedMessages}
        pendingMessages={pendingMessages}
        emptyText={
          room
            ? undefined
            : "Waiting for your first message. The chat opens when you send it."
        }
        currentAgentName="default"
        sendMessage={sendMessage}
        isMobile={isMobile}
        stagedStructures={stagedStructures}
        onRemoveStructure={(idx) => {
          setStagedStructures((prev) => prev.filter((_, i) => i !== idx));
        }}
        prefillText={prefillText}
        activeTasks={activeTasks}
        turns={turns}
        busy={replies ? working[0]?.actionName : undefined}
        onDismissTask={dismissTask}
        onCancelTask={handleCancelTask}
        onRereply={selectedActionId !== "none" ? handleRereply : undefined}
        replyerControl={
          <>
          <ReplyerControl
            specificActions={replyers.specific}
            subjectIdentifier={subjectIdentifier}
            actions={replyers.rest}
            selection={selection}
            onSelect={(next) => {
              setPickedByHand(true);
              setSelection(next);
            }}
            action={action}
            form={form}
            registry={registry}
            hiddenArgs={hiddenArgs}
            hasPriorTask={!!latestTask}
          />
          {selectedActionId !== "none" && (
            <AutoModeToggle auto={autoMode.auto} onChange={autoMode.setAuto} />
          )}
          </>
        }
      />
    </div>
  );
}
