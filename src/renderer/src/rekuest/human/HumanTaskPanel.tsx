import { Button } from "@/core/ui/button";
import { Card } from "@/core/ui/card";
import { Form } from "@/core/ui/form";
import { Input } from "@/core/ui/input";
import { useDialog } from "@/core/dialogs/registry";
import { toast } from "@/core/notify";
import { usePortForm } from "@arkitektio/bsx/ports/engine/usePortForm";
import { useWidgetRegistry } from "@arkitektio/bsx/ports/engine/WidgetsContext";
import { ArgsContainer } from "@arkitektio/bsx/ports/widgets/ArgsContainer";
import { Hand } from "lucide-react";
import { useState } from "react";
import {
  AgentKind,
  ArgPortFragment,
  PostmanTaskFragment,
  TaskEventKind,
  useCompleteHumanTaskMutation,
  useDeclineHumanTaskMutation,
  useHumanTaskTokenMutation,
  useMyHumanAgentQuery,
  useStartHumanTaskMutation,
} from "../api/graphql";

/** A structure argument's id: the `{__identifier, object}` an assign sends, or a bare id. */
const idOf = (value: unknown): string | undefined => {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "object" in value) return String((value as { object: unknown }).object);
  return undefined;
};

type Participant = { role: string; entity: string };
const participantsOf = (value: unknown): Participant[] =>
  (Array.isArray(value) ? value : []).flatMap((row) => {
    const entity = idOf((row as { entity?: unknown })?.entity);
    const role = (row as { role?: unknown })?.role;
    return entity && typeof role === "string" ? [{ role, entity }] : [];
  });

/** A task in a person's inbox: they start it, finish it with the action's returns, or turn it down. */
export const HumanTaskPanel = ({ task }: { task: PostmanTaskFragment }) => {
  const [start, started] = useStartHumanTaskMutation();
  const [complete, completed] = useCompleteHumanTaskMutation();
  const [decline, declined] = useDeclineHumanTaskMutation();
  const [mintToken] = useHumanTaskTokenMutation();
  const { openDialog } = useDialog();
  const [reason, setReason] = useState("");
  // The returns, asked for the way an action's arguments are.
  const ports = (task.action.returns ?? []) as unknown as ArgPortFragment[];
  const form = usePortForm({ ports, overwrites: {} });
  const { registry } = useWidgetRegistry();

  const { data: me } = useMyHumanAgentQuery({ skip: task.agent?.kind !== AgentKind.Human });

  // Only the person it is for does it; whoever sent it just watches.
  if (task.agent?.kind !== AgentKind.Human || task.isDone) return null;
  if (!me?.myHumanAgent || me.myHumanAgent.id !== task.agent.id) return null;
  const busy = started.loading || completed.loading || declined.loading;
  const isStarted = task.events.some((event) => event.kind === TaskEventKind.Started);
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : String(e));

  const submit = form.handleSubmit(async (returns) => {
    await complete({ variables: { input: { task: task.id, returns } } }).catch(fail);
  });

  // `perform`: done is recording the protocol's event in mikro, as the work of this task.
  const args = (task.args ?? {}) as Record<string, unknown>;
  const protocol = task.action.key === "perform" ? idOf(args.protocol) : undefined;
  const record = () =>
    protocol &&
    openDialog(
      "recordevent",
      {
        protocol,
        participants: participantsOf(args.participants),
        note: typeof args.note === "string" ? args.note : undefined,
        task: {
          headers: async (): Promise<Record<string, string>> => {
            const { data } = await mintToken({ variables: { input: { task: task.id } } });
            const token = data?.humanTaskToken;
            return token ? { "rekuest-task": token } : {};
          },
          onRecorded: (event: string) =>
            complete({
              variables: {
                input: { task: task.id, returns: { event: { __identifier: "@mikro/protocolevent", object: event } } },
              },
            }),
        },
      },
      { size: "large" },
    );

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2 font-medium">
        <Hand className="h-4 w-4" />
        This is for a person to do
      </div>
      {!isStarted && (
        <Button
          variant="outline"
          className="w-fit"
          disabled={busy}
          onClick={() => start({ variables: { input: { task: task.id } } }).catch(fail)}
        >
          Start
        </Button>
      )}
      {protocol ? (
        <Button className="w-fit" disabled={busy} onClick={record}>
          Record what you did…
        </Button>
      ) : (
        <Form {...form}>
          <form onSubmit={submit} className="flex flex-col gap-3">
            {ports.length > 0 && <ArgsContainer registry={registry} ports={ports} groups={[]} path={[]} />}
            <Button type="submit" className="w-fit" disabled={busy}>
              Done
            </Button>
          </form>
        </Form>
      )}
      <div className="flex items-center gap-2">
        <Input placeholder="Why not (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() =>
            decline({ variables: { input: { task: task.id, reason: reason || null } } }).catch(fail)
          }
        >
          Decline
        </Button>
      </div>
    </Card>
  );
};
