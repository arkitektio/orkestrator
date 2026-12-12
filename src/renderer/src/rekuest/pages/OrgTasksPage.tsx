import { Badge } from "@/core/ui/badge";
import { Button } from "@/core/ui/button";
import { DateTimeRangePicker } from "@/core/ui/date-time-range-picker";
import { RekuestTask } from "@/core/linkers";
import { AgentKind, Ordering, TaskEventKind } from "@/rekuest/api/graphql";
import TaskList from "@/rekuest/components/lists/TaskList";
import { OrgTasksUpdater } from "@/rekuest/components/updaters/OrgTasksUpdater";
import {
  TASK_DONE_FILTER_OPTIONS as DONE_OPTIONS,
  TASK_STATE_FILTER_OPTIONS as STATE_OPTIONS,
} from "@/rekuest/lib/taskStatus";
import { X } from "lucide-react";
import {
  parseAsArrayOf,
  parseAsBoolean,
  parseAsIsoDateTime,
  parseAsStringLiteral,
  useQueryState,
} from "@/core/util/hooks/use-search-param-state";
import { REKUEST_HELP } from "../help";

/** Who a task was given to: a person (their human agent) or an app's agent. */
const DONE_BY = {
  people: { label: "People", kinds: [AgentKind.Human] },
  apps: { label: "Apps", kinds: [AgentKind.Websocket, AgentKind.Webhook] },
} as const;
type DoneBy = keyof typeof DONE_BY;

/**
 * Org-wide tasks view: every root task across the organization (the `tasks`
 * query, unscoped), paginated and filterable. This is intentionally separate
 * from the per-user "Tasks" page, which is driven by the caller-scoped
 * `mytasks` stream.
 */
const OrgTasksPage = () => {
  const [createdAfter, setCreatedAfter] = useQueryState(
    "after",
    parseAsIsoDateTime,
  );
  const [createdBefore, setCreatedBefore] = useQueryState(
    "before",
    parseAsIsoDateTime,
  );

  const [isDone, setIsDone] = useQueryState("done", parseAsBoolean);

  const [doneBy, setDoneBy] = useQueryState(
    "by",
    parseAsStringLiteral(Object.keys(DONE_BY) as DoneBy[]),
  );

  const [stateFilter, setStateFilter] = useQueryState<TaskEventKind[]>(
    "state",
    parseAsArrayOf(
      parseAsStringLiteral(Object.values(TaskEventKind)),
    ).withDefault([]),
  );

  const toggleDone = (value: boolean) =>
    setIsDone((prev) => (prev === value ? null : value));

  const toggleState = (value: TaskEventKind) =>
    setStateFilter((prev) =>
      prev.includes(value) ? prev.filter((s) => s !== value) : [...prev, value],
    );

  const hasActiveFilters =
    createdAfter || createdBefore || isDone !== null || doneBy !== null || stateFilter.length > 0;

  const clearFilters = () => {
    setCreatedAfter(null);
    setCreatedBefore(null);
    setIsDone(null);
    setDoneBy(null);
    setStateFilter([]);
  };

  return (
    <RekuestTask.ListPage
      title={"Org Tasks"}
      description="Every task running across the organization, by everyone."
      help={REKUEST_HELP.orgTasks}
      pageActions={
        <DateTimeRangePicker
          initialDateFrom={createdAfter ?? undefined}
          initialDateTo={createdBefore ?? undefined}
          onUpdate={({ range }) => {
            setCreatedAfter(range.from || null);
            setCreatedBefore(range.to || null);
          }}
        />
      }
    >
      <div className="flex h-full flex-col gap-4 p-3">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-sm font-medium text-muted-foreground">
              Status:
            </span>
            {DONE_OPTIONS.map(({ label, value }) => (
              <Badge
                key={label}
                variant={isDone === value ? "default" : "outline"}
                className="cursor-pointer select-none"
                onClick={() => toggleDone(value)}
              >
                {label}
              </Badge>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-sm font-medium text-muted-foreground">
              Done by:
            </span>
            {(Object.keys(DONE_BY) as DoneBy[]).map((key) => (
              <Badge
                key={key}
                variant={doneBy === key ? "default" : "outline"}
                className="cursor-pointer select-none"
                onClick={() => setDoneBy((prev) => (prev === key ? null : key))}
              >
                {DONE_BY[key].label}
              </Badge>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-sm font-medium text-muted-foreground">
              State:
            </span>
            {STATE_OPTIONS.map(({ label, value }) => (
              <Badge
                key={value}
                variant={stateFilter.includes(value) ? "default" : "outline"}
                className="cursor-pointer select-none"
                onClick={() => toggleState(value)}
              >
                {label}
              </Badge>
            ))}
          </div>

          {hasActiveFilters && (
            <div>
              <Button
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3 mr-1" />
                Clear filters
              </Button>
            </div>
          )}
        </div>

        <OrgTasksUpdater />
        <TaskList
          order={{ createdAt: Ordering.Desc }}
          filters={{
            createdAfter: createdAfter ?? undefined,
            createdBefore: createdBefore ?? undefined,
            isDone: isDone ?? undefined,
            agentKind: doneBy ? [...DONE_BY[doneBy].kinds] : undefined,
            state: stateFilter.length > 0 ? stateFilter : undefined,
          }}
        />
      </div>
    </RekuestTask.ListPage>
  );
};

export default OrgTasksPage;
