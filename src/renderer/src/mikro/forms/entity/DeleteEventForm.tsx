import { useGraphQLDialog } from "@/core/dialogs/useGraphQLDialog";
import { Button } from "@/core/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { useDeleteProtocolEventMutation } from "../../api/graphql";

/** Delete an event and its participations; its history keeps them. */
export const DeleteEventForm = ({ event }: { event: string }) => {
  const [remove] = useDeleteProtocolEventMutation({ refetchQueries: ["GetProtocolEvents", "GetEntity"] });
  const submit = useGraphQLDialog(remove, { errorTitle: "Couldn't delete the event" });
  return (
    <>
      <DialogHeader>
        <DialogTitle>Delete event</DialogTitle>
        <DialogDescription>It drops out of every timeline and filter. Its history keeps it.</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="destructive" onClick={() => submit({ variables: { id: event } })}>
          Delete
        </Button>
      </DialogFooter>
    </>
  );
};
