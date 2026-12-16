import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { RekuestSpace } from "@/core/linkers";
import { freeSpot } from "@/core/model/affine";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { cn } from "@/core/util/utils";
import { AgentKind, type ListAgentFragment, Ordering, useAgentsQuery, useSpaceQuery, useSpacesQuery } from "@/rekuest/api/graphql";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { isAffine } from "../components/space/stageMath";
import { useRoomPlacing } from "../components/space/useRoomPlacing";

/** What an agent is, in a word: a thing, a person or an app. */
const kindOf = (kind: AgentKind): string => (kind === AgentKind.Thing ? "Thing" : kind === AgentKind.Human ? "Person" : "App");

/** The rooms to put it in, by name, and a new one. */
const SpacePicker = ({ value, onChange }: { value: string | null; onChange: (space: string) => void }) => {
  const { openDialog } = useDialog();
  const { data } = useSpacesQuery({ variables: { pagination: { limit: 500 }, ordering: [{ name: Ordering.Asc }] } });
  return (
    <div className="flex gap-2">
      <Select value={value ?? undefined} onValueChange={onChange}>
        <SelectTrigger id="place-space" className="flex-1">
          <SelectValue placeholder="Pick a space" />
        </SelectTrigger>
        <SelectContent>
          {data?.spaces.map((space) => (
            <SelectItem key={space.id} value={space.id}>
              {space.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button type="button" variant="outline" onClick={() => openDialog("createspace", { onCreated: (space) => onChange(space.id) })}>
        <Plus className="size-4" />
        New space
      </Button>
    </div>
  );
};

/** The agents of the lab that can be placed (they have an extent), found by name: things, people and apps. Those already in the room are left out. */
const AgentPicker = ({ value, onChange, here }: { value: string | null; onChange: (agent: ListAgentFragment) => void; here: ReadonlySet<string> }) => {
  const [search, setSearch] = useState("");
  const { data, loading } = useAgentsQuery({
    variables: { filters: { search: search.trim() || undefined, placeable: true }, pagination: { limit: 30 } },
  });
  const agents = (data?.agents ?? []).filter((agent) => !here.has(agent.id));
  return (
    <div className="flex flex-col gap-2">
      <Input id="place-agent" autoFocus placeholder="Search things, people and apps" value={search} onChange={(event) => setSearch(event.target.value)} />
      <div role="listbox" aria-label="Agents" className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
        {agents.map((agent) => (
          <button
            key={agent.id}
            type="button"
            role="option"
            aria-selected={agent.id === value}
            onClick={() => onChange(agent)}
            className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted/60", agent.id === value && "bg-muted")}
          >
            <span className="min-w-0 truncate">{agent.name}</span>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">{kindOf(agent.kind)}</span>
          </button>
        ))}
        {data && agents.length === 0 && !loading && <p className="px-2 py-1.5 text-sm text-muted-foreground">No agent with a size found. A thing gets one on its page or a room's stage; an app declares its own.</p>}
      </div>
    </div>
  );
};

/**
 * Put an agent in a room: a thing, a person or an app, set down on a free spot of its floor,
 * to be moved where it belongs on the stage. Given the agent (from its menu) it asks for the
 * space and opens it after; given the space (the stage's Add agent) it asks for the agent.
 * An agent is in one room at a time, so placed here it leaves the room it was in.
 */
export const PlaceInSpaceDialog = (props: { agent?: { id: string; name?: string | null }; space?: string }) => {
  const navigate = useNavigate();
  const [spaceId, setSpaceId] = useState<string | null>(props.space ?? null);
  const [agent, setAgent] = useState<{ id: string; name?: string | null } | null>(props.agent ?? null);
  const { data } = useSpaceQuery({ variables: { id: spaceId ?? "" }, skip: !spaceId });
  const space = data?.space.id === spaceId ? data?.space : undefined;
  const room = space ? (space.reference ?? space.name) : "";
  const { place, record } = useRoomPlacing(spaceId ?? "", room);
  const here = useMemo(() => new Set(space?.placements.map((placement) => placement.agent.id) ?? []), [space]);
  const already = !!agent && here.has(agent.id);

  const { submit, submitting } = useDialogSubmit(
    async () => {
      if (!space || !agent) return;
      if (!already) {
        // Clear of what stands on the floor, as a new box is.
        const taken = space.placements.filter((placement) => !placement.on).map((placement) => placement.affineMatrix).filter(isAffine);
        const saved = await place(agent.id, freeSpot(taken));
        if (saved) await record(saved);
      }
    },
    {
      errorTitle: `Couldn't place ${agent?.name ?? "it"} here`,
      onSuccess: () => {
        // From the agent, its new room opens; on the stage it is there already.
        if (!props.space && spaceId) navigate(RekuestSpace.linkBuilder(spaceId));
      },
    },
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>{props.agent ? `Place ${props.agent.name ?? "it"} in a space` : "Add an agent to this space"}</DialogTitle>
        <DialogDescription>
          It is put down on a free spot of the floor; double-click it on the stage to move it where it belongs. An agent is in one room at a time: it
          leaves the room it was in. Only agents with a size are listed.
        </DialogDescription>
      </DialogHeader>
      <DialogForm
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <DialogBody className="flex flex-col gap-3">
          {!props.space && (
            <div className="flex flex-col gap-1">
              <Label htmlFor="place-space">Space</Label>
              <SpacePicker value={spaceId} onChange={setSpaceId} />
            </div>
          )}
          {!props.agent && (
            <div className="flex flex-col gap-1">
              <Label htmlFor="place-agent">Agent</Label>
              <AgentPicker value={agent?.id ?? null} onChange={setAgent} here={here} />
            </div>
          )}
          {already && <p className="text-sm text-muted-foreground">{agent?.name ?? "It"} is in this space already.</p>}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting || !space || !agent}>
            {already ? "Open the space" : "Place"}
          </Button>
        </DialogFooter>
      </DialogForm>
    </>
  );
};
