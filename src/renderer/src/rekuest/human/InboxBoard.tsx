import { useDropTarget } from "@/core/dnd/react";
import type { DragSession } from "@/core/dnd/types";
import { ErrorNote } from "@/core/ui/error-note";
import { reportErrorAs } from "@/core/notify";
import { cn } from "@/core/util/utils";
import { useMemo } from "react";
import { type InboxTaskFragment, useInboxDoneQuery, useInboxTasksQuery, useMyHumanAgentQuery } from "../api/graphql";
import { OrgTasksUpdater } from "../components/updaters/OrgTasksUpdater";
import { boardOf, type Lane, LANES } from "./inboxLanes";
import { INBOX_CARD_DRAG, InboxCard, type InboxCardDrag } from "./InboxCard";
import { useInboxActions } from "./useInboxActions";

/** What a new task given to anyone makes the board read again (a stable array: the feed restarts on a new one). */
const BOARD_QUERIES = ["InboxTasks", "InboxDone"] as const;

const cardOf = (session: DragSession): InboxCardDrag | null =>
  session.origin === "internal" && session.kind === INBOX_CARD_DRAG ? (session.data as InboxCardDrag) : null;

/** Which moves a lane takes: To do → Doing starts it; a card that asks for nothing can be dropped on Done. */
const accepts = (lane: Lane, card: InboxCardDrag) =>
  (lane === "doing" && card.lane === "todo") || (lane === "done" && card.lane !== "done" && card.finishesInPlace);

const Column = ({
  lane,
  label,
  hint,
  tasks,
  onDrop,
}: {
  lane: Lane;
  label: string;
  hint: string;
  tasks: InboxTaskFragment[];
  onDrop: (card: InboxCardDrag, lane: Lane) => void;
}) => {
  const { ref, isOver } = useDropTarget({
    accepts: (session) => {
      const card = cardOf(session);
      return !!card && accepts(lane, card);
    },
    onDrop: (payload) => {
      const card = cardOf(payload as DragSession);
      if (card) onDrop(card, lane);
    },
  });

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-2 px-1 text-sm font-semibold" title={hint}>
        {label}
        <span className="text-xs font-normal tabular-nums text-muted-foreground">{tasks.length}</span>
      </div>
      <div
        ref={ref}
        className={cn("flex min-h-32 flex-1 flex-col gap-2 rounded-lg bg-muted/40 p-2 transition-colors", isOver && "bg-primary/10 ring-1 ring-primary/40")}
      >
        {tasks.map((task) => (
          <InboxCard key={task.id} task={task} lane={lane} />
        ))}
        {tasks.length === 0 && !isOver && <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">Nothing here</div>}
      </div>
    </div>
  );
};

/**
 * The inbox as a board: what waits on you, in lanes. Needs your OK (holds of
 * your runs, only while there are any), To do, Doing, Done. A card moves by
 * its grip or by the buttons on it; the board follows the org's task feed, so
 * work given to you shows up as it is sent.
 */
export const InboxBoard = () => {
  const { data, error } = useInboxTasksQuery({ fetchPolicy: "cache-and-network" });
  const { data: me } = useMyHumanAgentQuery();
  const agent = me?.myHumanAgent?.id;
  const { data: done } = useInboxDoneQuery({ variables: { agent: agent ?? "" }, skip: !agent, fetchPolicy: "cache-and-network" });
  const actions = useInboxActions();

  const board = useMemo(() => boardOf(data?.open ?? [], data?.holds ?? [], done?.tasks ?? []), [data, done]);

  const onDrop = (card: InboxCardDrag, lane: Lane) => {
    if (lane === "doing") actions.start(card.id).catch(reportErrorAs("Couldn't start it"));
    if (lane === "done") actions.complete(card.id).catch(reportErrorAs("Couldn't finish it"));
  };

  return (
    <div className="flex flex-col gap-3">
      <OrgTasksUpdater queries={BOARD_QUERIES} />
      {error && !data && <ErrorNote error={error} title="Couldn't load your inbox" />}
      <div className="flex flex-col gap-3 md:flex-row">
        {LANES.filter(({ lane }) => lane !== "approve" || board.approve.length > 0).map(({ lane, label, hint }) => (
          <Column key={lane} lane={lane} label={label} hint={hint} tasks={board[lane]} onDrop={onDrop} />
        ))}
      </div>
    </div>
  );
};
