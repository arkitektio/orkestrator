import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { RekuestSpace } from "@/core/linkers";
import { freeSpot } from "@/core/model/affine";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Label } from "@/core/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { Ordering, useSpaceQuery, useSpacesQuery } from "@/rekuest/api/graphql";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { isAffine } from "../components/space/stageMath";
import { useRoomPlacing } from "../components/space/useRoomPlacing";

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

/**
 * Put an agent in a room picked here, on a free spot of its floor, and open the room.
 * The other way round, from the room, is `AddToSpaceDialog`.
 */
export const PlaceInSpaceDialog = ({ agent }: { agent: { id: string; name?: string | null } }) => {
  const navigate = useNavigate();
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const { data } = useSpaceQuery({ variables: { id: spaceId ?? "" }, skip: !spaceId });
  const space = data?.space.id === spaceId ? data?.space : undefined;
  const room = space ? (space.reference ?? space.name) : "";
  const { place, record } = useRoomPlacing(spaceId ?? "", room);
  const already = !!space?.placements.some((placement) => placement.agent.id === agent.id);

  const { submit, submitting } = useDialogSubmit(
    async () => {
      if (!space) return;
      if (!already) {
        // Clear of what stands on the floor, as a new box is.
        const taken = space.placements.filter((placement) => !placement.on).map((placement) => placement.affineMatrix).filter(isAffine);
        const saved = await place(agent.id, freeSpot(taken));
        if (saved) await record(saved);
      }
    },
    {
      errorTitle: `Couldn't place ${agent.name ?? "it"} here`,
      onSuccess: () => {
        if (spaceId) navigate(RekuestSpace.linkBuilder(spaceId));
      },
    },
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>{`Place ${agent.name ?? "it"} in a space`}</DialogTitle>
        <DialogDescription>
          It is put down on a free spot of the floor; drag it where it belongs on the stage. It is in one room at a time, so it leaves the room it was in.
        </DialogDescription>
      </DialogHeader>
      <DialogForm
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <DialogBody className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="place-space">Space</Label>
            <SpacePicker value={spaceId} onChange={setSpaceId} />
          </div>
          {already && <p className="text-sm text-muted-foreground">{agent.name ?? "It"} is in this space already.</p>}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting || !space}>
            {already ? "Open the space" : "Place"}
          </Button>
        </DialogFooter>
      </DialogForm>
    </>
  );
};
