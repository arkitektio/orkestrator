import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { freeSpot } from "@/core/model/affine";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { useCreateThingMutation } from "@/rekuest/api/graphql";
import { useState } from "react";
import { metersOf } from "../components/space/stageMath";
import { useRoomPlacing } from "../components/space/useRoomPlacing";

/** The label every surface carries: what the stage draws as a slab, and pickers filter by. */
export const SURFACE_LABEL = "surface";

const SIDES = [
  { key: "width", label: "Width (mm)" },
  { key: "depth", label: "Depth (mm)" },
  { key: "height", label: "Height (mm)" },
] as const;

/**
 * A box in a room: a bench, a shelf, a tabletop. It is a thing (labelled "surface")
 * whose footprint is the box, put down on a free spot of the room's floor. It has dynamic
 * slots: a thing put down anywhere on it gets a slot there.
 */
export const AddSurfaceDialog = (props: { space: string; room: string; taken: unknown[] }) => {
  const [name, setName] = useState("Bench");
  const [sides, setSides] = useState({ width: "1800", depth: "750", height: "900" });
  const [create] = useCreateThingMutation();
  const { place } = useRoomPlacing(props.space, props.room);
  const meters = { width: metersOf(sides.width), depth: metersOf(sides.depth), height: metersOf(sides.height) };
  const ready = !!name.trim() && meters.width !== null && meters.depth !== null && meters.height !== null;

  const { submit, submitting } = useDialogSubmit(
    async () => {
      if (!ready) return;
      const { data } = await create({
        variables: {
          input: { name: name.trim(), label: SURFACE_LABEL, footprint: [meters.width!, meters.height!, meters.depth!], dynamicSlots: true, space: props.space },
        },
      });
      const thing = data?.createThing.id;
      if (thing) await place(thing, freeSpot(props.taken));
    },
    { errorTitle: "Couldn't add the box" },
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add a box</DialogTitle>
        <DialogDescription>A surface of the room, such as a bench or a shelf: a thing other things are put down on.</DialogDescription>
      </DialogHeader>
      <DialogForm
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <DialogBody className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="surface-name">Name</Label>
            <Input id="surface-name" autoFocus value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            {SIDES.map((side) => (
              <div key={side.key} className="flex flex-col gap-1">
                <Label htmlFor={`surface-${side.key}`}>{side.label}</Label>
                <Input
                  id={`surface-${side.key}`}
                  inputMode="decimal"
                  value={sides[side.key]}
                  aria-invalid={meters[side.key] === null}
                  onChange={(event) => setSides({ ...sides, [side.key]: event.target.value })}
                />
              </div>
            ))}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting || !ready}>
            Add
          </Button>
        </DialogFooter>
      </DialogForm>
    </>
  );
};
