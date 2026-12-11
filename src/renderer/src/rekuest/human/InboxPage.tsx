import { RekuestTask } from "@/core/linkers";
import { toast } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { Ordering, useEnsureHumanAgentMutation, useForgetByHandMutation, useMyHumanAgentQuery } from "@/rekuest/api/graphql";
import TaskList from "@/rekuest/components/lists/TaskList";
import { useEffect } from "react";
import { NewTodoButton } from "./AskPerson";
import { BUILTINS } from "./builtins";

/** What you took on by hand ("Do it myself"), to drop again. */
const TakenOn = () => {
  const { data, refetch } = useMyHumanAgentQuery();
  const [forget] = useForgetByHandMutation();
  const taken = (data?.myHumanAgent?.implementations ?? []).filter((i) => !BUILTINS.includes(i.interface));
  if (taken.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="text-sm font-medium">What you took on</div>
      {taken.map((implementation) => (
        <div key={implementation.id} className="flex items-center justify-between gap-2 text-sm">
          <span className="truncate">{implementation.action.name}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              forget({ variables: { input: { implementation: implementation.id } } })
                .then(() => refetch())
                .catch((e: unknown) => toast.error(e instanceof Error ? e.message : String(e)))
            }
          >
            Forget
          </Button>
        </div>
      ))}
    </div>
  );
};

/** What waits on you: tasks given to you as a person, and holds you decide. */
const InboxPage = () => {
  // Opening the inbox makes you someone others can send work (review, to-do).
  const [ensure] = useEnsureHumanAgentMutation();
  useEffect(() => {
    void ensure().catch(() => {});
  }, [ensure]);

  return (
    <RekuestTask.ListPage
      title="Inbox"
      description="What waits on you: work given to you, and runs that wait for your approval."
      pageActions={<NewTodoButton />}
    >
      <div className="flex h-full flex-col gap-6 p-3">
        <TaskList title="To do" order={{ createdAt: Ordering.Desc }} filters={{ humanForMe: true }} />
        <TaskList title="Approvals" order={{ createdAt: Ordering.Desc }} filters={{ heldForMe: true }} />
        <TakenOn />
      </div>
    </RekuestTask.ListPage>
  );
};

export default InboxPage;
