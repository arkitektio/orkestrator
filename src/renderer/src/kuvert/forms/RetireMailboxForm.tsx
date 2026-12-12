import { ReasonForm } from "@/core/lifecycle/ReasonForm";
import { ListMailAccountsDocument, useRetireMailAccountMutation } from "../api/graphql";

/** Retire a mailbox: read-only, never synced, out of the mailbox list until reinstated. */
export const RetireMailboxForm = (props: { id: string }) => {
  const [retire] = useRetireMailAccountMutation({ refetchQueries: [ListMailAccountsDocument] });
  return (
    <ReasonForm
      title="Retire mailbox"
      description="A retired mailbox keeps its mail here, read-only: it is never synced or sent from, and leaves the mailbox list (the Retired filter shows it). Reinstate it any time."
      confirmLabel="Retire"
      errorTitle="Couldn't retire the mailbox"
      onSubmit={(reason) => retire({ variables: { id: props.id, reason } })}
    />
  );
};
