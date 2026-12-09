import { useGraphQLDialog } from "@/core/dialogs/useGraphQLDialog";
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
import { useState } from "react";
import { useGetInstrumentSummaryQuery, useUpdateInstrumentMutation } from "../api/graphql";
import { shortRef } from "../components/instrument/instrumentFacts";

/**
 * Name an instrument, or take its name away. The name is a label only: the
 * instrument stays the same optics under the same ref, and everything
 * acquired on it stays with it.
 */
export const NameInstrumentForm = (props: { instrument: string }) => {
  const { data } = useGetInstrumentSummaryQuery({ variables: { id: props.instrument } });
  // The field opens on the name it has; without the answer yet, on an empty one.
  const current = data?.instrument.name ?? "";
  const [typed, setTyped] = useState<string | null>(null);
  const name = typed ?? current;

  // `UpdateInstrument` selects `id` and `name`, so Apollo renames it on every surface.
  const [update, { loading }] = useUpdateInstrumentMutation();
  const submit = useGraphQLDialog(update, { errorTitle: "Couldn't name the instrument" });

  return (
    <DialogForm
      onSubmit={(event) => {
        event.preventDefault();
        submit({ variables: { input: { id: props.instrument, name: name.trim() || null } } });
      }}
    >
      <DialogHeader>
        <DialogTitle>Name the instrument</DialogTitle>
        <DialogDescription>
          What your facility calls it. The name is a label: its optics and what was acquired on it
          stay as they are. Leave it empty to go back to its short reference.
        </DialogDescription>
      </DialogHeader>

      <DialogBody>
        <Input
          autoFocus
          aria-label="Name"
          placeholder="e.g. LSM 980, room 2.14"
          value={name}
          onChange={(event) => setTyped(event.target.value)}
        />
        {data && (
          <div className="font-mono text-xs text-muted-foreground">{shortRef(data.instrument.ref)}</div>
        )}
      </DialogBody>

      <DialogFooter>
        <Button type="submit" disabled={loading}>
          {loading ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </DialogForm>
  );
};
