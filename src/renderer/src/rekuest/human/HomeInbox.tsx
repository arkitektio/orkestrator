import { HomeSection } from "@/core/layout/ModuleHome";
import { Link } from "react-router-dom";
import { Ordering, useListTasksQuery } from "../api/graphql";
import TaskCard from "../components/cards/TaskCard";

/** What is given to you as a person, on the home page; the inbox has the rest. Nothing while there is none. */
export const HomeInbox = () => {
  const { data } = useListTasksQuery({
    variables: { filter: { humanForMe: true }, pagination: { limit: 12 }, ordering: [{ createdAt: Ordering.Desc }] },
    fetchPolicy: "cache-and-network",
  });
  const tasks = data?.tasks ?? [];
  if (tasks.length === 0) return null;

  return (
    <HomeSection
      title={
        <>
          <span>For you to do</span>
          <Link to="/rekuest/inbox" className="ml-auto font-normal normal-case tracking-normal hover:text-foreground">
            Inbox →
          </Link>
        </>
      }
    >
      <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-2">
        {tasks.map((task) => (
          <TaskCard key={task.id} item={task} />
        ))}
      </div>
    </HomeSection>
  );
};
