import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { RekuestSpace } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { Textarea } from "@/core/ui/textarea";
import { type ListSpaceFragment, SpacesDocument, useCreateSpaceMutation } from "@/rekuest/api/graphql";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

/**
 * A new room of the lab: a name, and what it is. It starts empty; things are placed in it.
 * Its reference (what a Space blok's `room` finds it by) is made from the name. With
 * `onCreated` the room goes back to the caller (a picker selects it), else its page opens.
 */
export const CreateSpaceDialog = (props: { name?: string; onCreated?: (space: ListSpaceFragment) => void }) => {
  const navigate = useNavigate();
  const [name, setName] = useState(props.name ?? "");
  const [description, setDescription] = useState("");
  const [create] = useCreateSpaceMutation({ refetchQueries: [SpacesDocument] });

  const { submit, submitting } = useDialogSubmit(
    async () => {
      const { data } = await create({ variables: { input: { name: name.trim(), description: description.trim() || null } } });
      return data?.createSpace;
    },
    {
      errorTitle: "Couldn't create the space",
      onSuccess: (space) => {
        if (!space) return;
        if (props.onCreated) props.onCreated(space);
        else navigate(RekuestSpace.linkBuilder(space.id));
      },
    },
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>New space</DialogTitle>
        <DialogDescription>A room of the lab, where things are kept. It starts empty: place things in it.</DialogDescription>
      </DialogHeader>
      <DialogForm
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <DialogBody className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="space-name">Name</Label>
            <Input id="space-name" autoFocus required value={name} onChange={(event) => setName(event.target.value)} placeholder="Lab 2.14" />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="space-description">Description</Label>
            <Textarea id="space-description" rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting || !name.trim()}>
            Create
          </Button>
        </DialogFooter>
      </DialogForm>
    </>
  );
};
