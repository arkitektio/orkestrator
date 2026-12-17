import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { freeSpot } from "@/core/model/affine";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { useDebounce } from "@/core/util/hooks/use-debounce";
import { cn } from "@/core/util/utils";
import { AgentKind, useAgentsQuery, useSpaceQuery, useThingsQuery } from "@/rekuest/api/graphql";
import { Box, FileBox, Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DEFAULT_BOX, isAffine, localPose } from "../components/space/stageMath";
import { useRoomPlacing } from "../components/space/useRoomPlacing";
import { NewBoxForm } from "./addToSpace/NewBoxForm";
import { NewModelForm } from "./addToSpace/NewModelForm";

/** One agent to add: where it is now in words, and whether it gets its first size on the way in. */
type Candidate = { id: string; name: string; kind: AgentKind; where: string; unsized: boolean; role?: string | null };

/** What an agent is, in a word: a thing, a person or an app. */
const kindOf = (kind: AgentKind): string => (kind === AgentKind.Thing ? "Thing" : kind === AgentKind.Human ? "Person" : "App");

const isUnsized = (agent: { kind: AgentKind; placeable: boolean }) => agent.kind === AgentKind.Thing && !agent.placeable;

/** What can be put in the room: what is in it without a position first, then the lab's other things, people and apps. */
const useCandidates = (spaceId: string, search: string) => {
  const term = search.trim() || undefined;
  const { data: spaceData } = useSpaceQuery({ variables: { id: spaceId } });
  const things = useThingsQuery({ variables: { search: term } });
  // Things come from their own query, which also has those without a size.
  const others = useAgentsQuery({ variables: { filters: { search: term, placeable: true, excludeKinds: [AgentKind.Thing] }, pagination: { limit: 30 } } });
  const space = spaceData?.space;
  const here = new Set(space?.placements.map((placement) => placement.agent.id) ?? []);
  const waiting: Candidate[] = (space?.placements ?? [])
    .filter((placement) => !localPose(placement) && placement.agent.name.toLowerCase().includes((term ?? "").toLowerCase()))
    .map(({ agent, role }) => ({ id: agent.id, name: agent.name, kind: agent.kind, where: "here, not positioned", unsized: isUnsized(agent), role }));
  const elsewhere: Candidate[] = [
    ...((things.data ?? things.previousData)?.agents ?? []).map((thing) => ({
      id: thing.id,
      name: thing.name,
      kind: thing.kind,
      where: thing.placements[0] ? `in ${thing.placements[0].space.name}` : "",
      unsized: isUnsized(thing),
    })),
    ...((others.data ?? others.previousData)?.agents ?? []).map((agent) => ({ id: agent.id, name: agent.name, kind: agent.kind, where: "", unsized: false })),
  ].filter((candidate) => !here.has(candidate.id));
  return { space, candidates: [...waiting, ...elsewhere], loading: things.loading || others.loading, error: things.error ?? others.error };
};

/**
 * Add to a room: an agent of the lab found by name, or something new. It is put down on a free
 * spot of the floor. `onAdded` is told which agent, once it stands there.
 */
export const AddToSpaceDialog = (props: { space: string; onAdded?: (agent: string) => void }) => {
  const navigate = useNavigate();
  const { closeDialog } = useDialog();
  const [view, setView] = useState<"pick" | "box" | "model">("pick");
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Candidate | null>(null);
  const { space, candidates, loading, error } = useCandidates(props.space, useDebounce(search, 200));
  const room = space ? (space.reference ?? space.name) : "";
  const { place, record, resize } = useRoomPlacing(props.space, room);
  // Where things stand on the floor: what is added is put down clear of them.
  const taken = (space?.placements ?? []).filter((placement) => !placement.on).map((placement) => placement.affineMatrix).filter(isAffine);

  const { submit, submitting } = useDialogSubmit(
    async (agent: Candidate) => {
      if (agent.unsized) await resize(agent.id, DEFAULT_BOX);
      const saved = await place(agent.id, freeSpot(taken), agent.role);
      // It stands there already: a history that could not be kept is no reason to ask again.
      if (saved) await record(saved).catch(reportErrorAs(`Couldn't keep ${agent.name}'s move in its history`));
      return agent.id;
    },
    { errorTitle: `Couldn't add ${picked?.name ?? "it"}`, onSuccess: (agent) => props.onAdded?.(agent) },
  );

  if (view !== "pick" && space) {
    const Form = view === "box" ? NewBoxForm : NewModelForm;
    return <Form space={space.id} room={room} taken={taken} onAdded={props.onAdded} onBack={() => setView("pick")} />;
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add to {space?.name ?? "this space"}</DialogTitle>
        <DialogDescription>It is put down on a free spot of the floor. What is in another space leaves it.</DialogDescription>
      </DialogHeader>
      <DialogForm
        onSubmit={(event) => {
          event.preventDefault();
          if (picked && space) void submit(picked);
        }}
      >
        <DialogBody className="flex flex-col gap-3">
          <Input autoFocus aria-label="Search" placeholder="Search things, people and apps" value={search} onChange={(event) => setSearch(event.target.value)} />
          <div role="listbox" aria-label="Things, people and apps" className="flex h-64 flex-col gap-0.5 overflow-y-auto">
            {candidates.map((candidate) => (
              <button
                key={candidate.id}
                type="button"
                role="option"
                aria-selected={candidate.id === picked?.id}
                onClick={() => setPicked(candidate)}
                className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted/60", candidate.id === picked?.id && "bg-muted")}
              >
                <span className="min-w-0 truncate">{candidate.name}</span>
                <span className="ml-auto shrink-0 text-xs text-muted-foreground">{[kindOf(candidate.kind), candidate.where].filter(Boolean).join(" · ")}</span>
              </button>
            ))}
            {candidates.length === 0 && !loading && (
              <p className="px-2 py-1.5 text-sm text-muted-foreground">{error ? "Couldn't load what can be added." : "Nothing found. An app is listed once it declares its size."}</p>
            )}
          </div>
          {picked?.unsized && <p className="text-xs text-muted-foreground">{picked.name} has no size yet: it gets a 20 cm box, to resize on the stage.</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={!space} onClick={() => setView("box")}>
              <Box className="size-4" />
              New box
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={!space} onClick={() => setView("model")}>
              <FileBox className="size-4" />
              New from a model
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                closeDialog();
                navigate(`/rekuest/things/new?space=${encodeURIComponent(props.space)}`);
              }}
            >
              <Plus className="size-4" />
              New thing
            </Button>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting || !picked || !space}>
            {picked ? `Add ${picked.name}` : "Add"}
          </Button>
        </DialogFooter>
      </DialogForm>
    </>
  );
};
