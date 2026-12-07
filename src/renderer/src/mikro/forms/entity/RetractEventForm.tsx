import { useGraphQLDialog } from "@/core/dialogs/useGraphQLDialog";
import { Button } from "@/core/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { useRecordProtocolEventMutation } from "../../api/graphql";

/** Withdraw an event: a retraction supersedes it; nothing is deleted. */
export const RetractEventForm = ({ event, protocol, start }: { event: string; protocol: string; start: string }) => {
  const [record] = useRecordProtocolEventMutation({ refetchQueries: ["GetProtocolEvents", "GetEntity", "GetProtocolEvent"] });
  const submit = useGraphQLDialog(record, { errorTitle: "Couldn't retract the event" });
  return (
    <>
      <DialogHeader>
        <DialogTitle>Retract event</DialogTitle>
        <DialogDescription>
          It drops out of every timeline and filter. It stays on record, marked as retracted.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button
          variant="destructive"
          onClick={() => submit({ variables: { input: { protocol, start, supersedes: event, retracts: true } } })}
        >
          Retract
        </Button>
      </DialogFooter>
    </>
  );
};
