import { useState } from "react";

import {
  MyInstructionsDocument,
  type MyInstructionsQuery,
  useMyInstructionsQuery,
  useSetMyInstructionsMutation,
} from "@/alpaka/api/graphql";
import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Textarea } from "@/core/ui/textarea";

/** The user's own standing instructions: assistants read them each turn, and cannot change them. */
export const InstructionsDialog = () => {
  const { data, loading, error } = useMyInstructionsQuery({ fetchPolicy: "network-only" });
  const [save] = useSetMyInstructionsMutation();
  const { closeDialog } = useDialog();
  const [edited, setEdited] = useState<string | null>(null);
  const text = edited ?? data?.myInstructions?.text ?? "";

  const { submit, submitting } = useDialogSubmit(
    () =>
      save({
        variables: { input: { text } },
        update: (cache, { data: saved }) => {
          if (!saved) return;
          cache.writeQuery<MyInstructionsQuery>({
            query: MyInstructionsDocument,
            data: { myInstructions: saved.setMyInstructions },
          });
        },
      }),
    { errorTitle: "Couldn't save your instructions" },
  );

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Your instructions</DialogTitle>
        <DialogDescription>
          Assistants that support it read this before they answer you, in every room. Nobody else&apos;s
          answers change.
        </DialogDescription>
      </DialogHeader>
      <div className="py-4">
        {error ? (
          // Never an empty field here: saving it would replace what could not be read.
          <p className="text-sm text-destructive">Couldn&apos;t read your instructions: {error.message}</p>
        ) : (
          <Textarea
            aria-label="Your instructions"
            className="min-h-48"
            maxLength={8000}
            disabled={loading}
            value={text}
            onChange={(event) => setEdited(event.target.value)}
            placeholder={"Answer in German. Give lengths in micrometres.\nAsk before you move the stage by more than 1 mm."}
          />
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={closeDialog} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading || submitting || !!error || edited === null}>
          {submitting ? "Saving..." : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
};
