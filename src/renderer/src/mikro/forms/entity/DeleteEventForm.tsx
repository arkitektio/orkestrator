import { useGraphQLDialog } from "@/core/dialogs/useGraphQLDialog";
import { Button } from "@/core/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { useDeleteEventMutation } from "../../api/graphql";

/** Delete an event, its participations and (a measurement) the links saying what its data is of; the datasets stay, its history keeps it. */
export const DeleteEventForm = ({ event }: { event: string }) => {
  const [remove] = useDeleteEventMutation({ refetchQueries: ["GetEvents", "GetEntity", "GetInstanceMentions"] });
  const submit = useGraphQLDialog(remove, { errorTitle: "Couldn't delete the event" });
  return (
    <>
      <DialogHeader>
        <DialogTitle>Delete event</DialogTitle>
        <DialogDescription>It drops out of every timeline and filter; the datasets of a measurement stay. Its history keeps it.</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="destructive" onClick={() => submit({ variables: { id: event } })}>
          Delete
        </Button>
      </DialogFooter>
    </>
  );
};
