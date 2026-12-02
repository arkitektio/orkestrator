import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { RekuestMaterializedBlok } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import {
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogForm,
  DialogHeader,
  DialogTitle,
} from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { Skeleton } from "@/core/ui/skeleton";
import { cn } from "@/core/util/utils";
import {
  BlokAgentsQuery,
  ComponentContext,
  RemixCandidateFragment,
  useAgentBringsQuery,
  useBlokAgentsQuery,
  useRemixBlokMutation,
  useRemixSelectionQuery,
} from "@/rekuest/api/graphql";
import { useRekuest } from "@/rekuest/api/hooks";
import { Check, FilePlus2, Shuffle, Wand2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AgentLogo } from "../components/logo/BlokLogo";
import { OwnBlokLogo } from "../components/logo/OwnBlokLogo";
import { createBlokFromAgents } from "../lib/createBlokFromAgents";

type Agent = BlokAgentsQuery["agents"][number];
type Picked = { id: string; name: string };

const blokName = (candidate: RemixCandidateFragment) => candidate.name || candidate.blok.name;
const CONTEXT_WORD: Partial<Record<ComponentContext, string>> = {
  [ComponentContext.Panel]: "panel",
  [ComponentContext.Scene]: "scene",
};

const Dot = ({ on }: { on: boolean }) => (
  <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", on ? "bg-success" : "bg-muted-foreground/40")} />
);

const Heading = ({ children }: { children: React.ReactNode }) => (
  <h3 className="text-xs font-medium text-muted-foreground">{children}</h3>
);

/** The panels and scenes one agent brings, each ticked into the remix or out of it. */
const AgentBrings = (props: {
  agent: Picked;
  chosen: RemixCandidateFragment[];
  context?: ComponentContext;
  onToggle: (candidate: RemixCandidateFragment) => void;
}) => {
  const { data, loading } = useAgentBringsQuery({ variables: { agent: props.agent.id } });
  const chosenIds = new Set(props.chosen.map((candidate) => candidate.id));
  const bloks = data?.materializedBloks ?? [];
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-1.5 px-1 text-xs font-medium">{props.agent.name}</div>
      {loading && !data ? (
        <Skeleton className="h-7 w-full" />
      ) : bloks.length === 0 ? (
        <p className="px-1 pb-1 text-xs text-muted-foreground">
          Brings no panel or scene. Build from its states and actions instead.
        </p>
      ) : (
        bloks.map((candidate) => {
          const on = chosenIds.has(candidate.id);
          // One remix draws one way: panels together, or scenes together.
          const other = !on && props.context !== undefined && candidate.blok.context !== props.context;
          return (
            <button
              key={candidate.id}
              type="button"
              disabled={other}
              title={other ? `A remix holds ${CONTEXT_WORD[props.context!]}s only` : undefined}
              onClick={() => props.onToggle(candidate)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md border px-2.5 py-1.5 text-left text-sm transition-colors",
                on ? "border-primary/40 bg-primary/5" : "border-transparent hover:bg-muted/50",
                other && "opacity-40",
              )}
            >
              <OwnBlokLogo blok={candidate.blok} className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{blokName(candidate)}</span>
              <span className="shrink-0 text-[10px] text-muted-foreground">
                {CONTEXT_WORD[candidate.blok.context]}
              </span>
              <Check className={cn("h-3.5 w-3.5 shrink-0 text-primary", !on && "invisible")} />
            </button>
          );
        })
      )}
    </div>
  );
};

/**
 * A new blok, started from agents: choose the agents it is for, then remix
 * the panels or scenes they bring (side by side, on those agents), or build
 * one from their states and actions; or start empty in the editor. Opened on
 * agents' own bloks (`materializedBloks`), it starts with them and their
 * agents chosen.
 */
export const RemixBlokDialog = (props: { materializedBloks?: string[] }) => {
  const navigate = useNavigate();
  const client = useRekuest();
  const { closeDialog } = useDialog();
  const asked = props.materializedBloks ?? [];
  const [agents, setAgents] = useState<Picked[]>([]);
  const [chosen, setChosen] = useState<RemixCandidateFragment[]>([]);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");

  const start = useRemixSelectionQuery({ variables: { ids: asked }, skip: asked.length === 0 });
  useEffect(() => {
    const found = start.data?.materializedBloks;
    if (!found) return;
    const byId = new Map(found.map((candidate) => [candidate.id, candidate]));
    const own = asked
      .map((id) => byId.get(id))
      .filter((candidate): candidate is RemixCandidateFragment => !!candidate?.declaredBy);
    setChosen(own);
    setAgents([...new Map(own.map((candidate) => [candidate.declaredBy!.id, candidate.declaredBy!])).values()]);
    // Started once, from what it was opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start.data]);
  const leftOut = start.data
    ? asked.length - start.data.materializedBloks.filter((candidate) => candidate.declaredBy).length
    : 0;

  const offered = useBlokAgentsQuery({ variables: { search: search || undefined } });
  const offeredAgents = (offered.data ?? offered.previousData)?.agents;
  const pickedIds = useMemo(() => new Set(agents.map((agent) => agent.id)), [agents]);

  const toggleAgent = (agent: Agent) => {
    if (pickedIds.has(agent.id)) {
      setAgents((all) => all.filter((each) => each.id !== agent.id));
      setChosen((all) => all.filter((candidate) => candidate.declaredBy?.id !== agent.id));
    } else {
      setAgents((all) => [...all, { id: agent.id, name: agent.name }]);
    }
  };
  const toggleBlok = (candidate: RemixCandidateFragment) =>
    setChosen((all) =>
      all.some((each) => each.id === candidate.id)
        ? all.filter((each) => each.id !== candidate.id)
        : [...all, candidate],
    );

  const context = chosen[0]?.blok.context;
  const suggestedName = [...new Set(chosen.map(blokName))].join(" + ");

  const [remix] = useRemixBlokMutation({ refetchQueries: ["AgentBloks", "ListMaterializedBloks"] });
  const remixing = useDialogSubmit(
    async () => {
      const { data } = await remix({
        variables: {
          input: { materializedBloks: chosen.map((candidate) => candidate.id), name: name.trim() || null },
        },
      });
      if (!data) throw new Error("The remix came back empty");
      return data.remixBlok;
    },
    {
      errorTitle: "Couldn't remix these bloks",
      onSuccess: (made) => navigate(RekuestMaterializedBlok.linkBuilder(made.id)),
    },
  );
  const building = useDialogSubmit(
    async () => {
      if (!client) throw new Error("Rekuest is not connected");
      const made = await createBlokFromAgents(client, agents.map((agent) => agent.id));
      navigate(made.path);
      if (made.unbound) {
        console.warn("Installing the new blok failed", made.unbound);
        throw new Error(`${made.name} was created, but could not be installed on these agents. Install it from its page.`);
      }
      return made;
    },
    { errorTitle: "Couldn't build a blok from these agents" },
  );
  const submitting = remixing.submitting || building.submitting;

  return (
    <>
      <DialogHeader>
        <DialogTitle>New blok</DialogTitle>
        <DialogDescription>
          Choose the agents it is for. Remix the panels or scenes they bring (they sit side by side and
          keep running on their agents), or build one from their states and actions. The originals stay
          as they are.
        </DialogDescription>
      </DialogHeader>
      <DialogForm
        onSubmit={(event) => {
          event.preventDefault();
          if (chosen.length > 0) void remixing.submit();
          else if (agents.length > 0) void building.submit();
        }}
      >
        <DialogBody className="flex flex-col gap-5">
          {leftOut > 0 && (
            <p className="text-xs text-muted-foreground">
              {leftOut === 1 ? "One blok is" : `${leftOut} bloks are`} not something an agent brings, so{" "}
              {leftOut === 1 ? "it is" : "they are"} left out.
            </p>
          )}

          <section className="flex flex-col gap-1.5">
            <Heading>Which agents?</Heading>
            <Input value={search} placeholder="Search agents…" onChange={(event) => setSearch(event.target.value)} />
            <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto py-1">
              {agents
                .filter((agent) => !offeredAgents?.some((offeredAgent) => offeredAgent.id === agent.id))
                .map((agent) => (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => {
                      setAgents((all) => all.filter((each) => each.id !== agent.id));
                      setChosen((all) => all.filter((candidate) => candidate.declaredBy?.id !== agent.id));
                    }}
                    className="flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs"
                  >
                    {agent.name}
                    <Check className="h-3 w-3 text-primary" />
                  </button>
                ))}
              {offeredAgents === undefined ? (
                <Skeleton className="h-7 w-full" />
              ) : (
                offeredAgents.map((agent) => {
                  const on = pickedIds.has(agent.id);
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => toggleAgent(agent)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                        on ? "border-primary/40 bg-primary/10" : "border-border hover:bg-muted/50",
                      )}
                    >
                      <AgentLogo agent={agent} className="h-3.5 w-3.5" />
                      <span className="max-w-[12rem] truncate">{agent.name}</span>
                      <Dot on={agent.connected} />
                      {on && <Check className="h-3 w-3 text-primary" />}
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {agents.length > 0 && (
            <section className="flex flex-col gap-2">
              <Heading>What they bring</Heading>
              {agents.map((agent) => (
                <AgentBrings key={agent.id} agent={agent} chosen={chosen} context={context} onToggle={toggleBlok} />
              ))}
            </section>
          )}

          {chosen.length > 0 && (
            <label className="flex flex-col gap-1.5">
              <Heading>Name</Heading>
              <Input
                value={name}
                placeholder={suggestedName || "Name of your blok"}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
          )}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            className="mr-auto"
            disabled={submitting}
            onClick={() => {
              closeDialog();
              navigate("/rekuest/bloks/new");
            }}
          >
            <FilePlus2 className="mr-2 h-4 w-4" />
            Start empty
          </Button>
          <Button type="button" variant="ghost" onClick={closeDialog} disabled={submitting}>
            Cancel
          </Button>
          {chosen.length > 0 ? (
            <Button type="submit" disabled={submitting}>
              <Shuffle className="mr-2 h-4 w-4" />
              Remix {chosen.length > 1 ? `${chosen.length} ${CONTEXT_WORD[context!] ?? "blok"}s` : ""}
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={submitting || agents.length === 0}
              title={agents.length === 0 ? "Choose an agent first" : "A blok with a part for each agent's states and actions"}
            >
              <Wand2 className="mr-2 h-4 w-4" />
              Build from {agents.length > 1 ? `${agents.length} agents` : "agent"}
            </Button>
          )}
        </DialogFooter>
      </DialogForm>
    </>
  );
};

export default RemixBlokDialog;
