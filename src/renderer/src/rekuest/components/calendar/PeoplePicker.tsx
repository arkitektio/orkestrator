import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Input } from "@/core/ui/input";
import { cn } from "@/core/util/utils";
import { AgentKind } from "@/rekuest/api/graphql";
import { AppWindow, Check } from "lucide-react";
import { useState } from "react";
import { Doer } from "./CalendarItems";

type Doable = { id: string; name: string; kind: AgentKind; user?: { sub: string } | null };

const Initials = ({ name }: { name: string }) => (
  <span className="grid size-full place-items-center rounded-full bg-muted text-[0.6rem] font-medium uppercase">{name.slice(0, 2)}</span>
);

/** A person's lok avatar, or an app's mark. */
export const DoerAvatar = ({ agent, className }: { agent: Doable; className?: string }) =>
  agent.kind === AgentKind.Human && agent.user?.sub ? (
    <span className={cn("size-7 shrink-0", className)}>
      <StructureDisplay identifier="@lok/user" id={agent.user.sub} variant="avatar" className="size-full" fallback={<Initials name={agent.name} />} />
    </span>
  ) : (
    <span className={cn("grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground", className)}>
      <AppWindow className="size-3.5" />
    </span>
  );

/** Pick one person: avatar and lok name per row; a filter once there are many. */
export const PeoplePicker = ({
  people,
  value,
  onChange,
}: {
  people: readonly Doable[];
  value?: string;
  onChange: (agent: string) => void;
}) => {
  const [filter, setFilter] = useState("");
  const shown = filter ? people.filter((person) => `${person.name} ${person.user?.sub ?? ""}`.toLowerCase().includes(filter.toLowerCase())) : people;
  return (
    <div className="space-y-1.5">
      {people.length > 6 && <Input className="h-8" placeholder="Find someone…" value={filter} onChange={(event) => setFilter(event.target.value)} />}
      <div className="flex max-h-48 flex-col gap-0.5 overflow-auto">
        {shown.map((person) => {
          const picked = person.id === value;
          return (
            <button
              key={person.id}
              type="button"
              aria-pressed={picked}
              onClick={() => onChange(person.id)}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted/60",
                picked && "bg-primary/10 ring-1 ring-primary/40 hover:bg-primary/15",
              )}
            >
              <DoerAvatar agent={person} />
              <span className="min-w-0 flex-1 truncate">
                <Doer agent={person} />
              </span>
              {picked && <Check className="size-4 shrink-0 text-primary" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};
