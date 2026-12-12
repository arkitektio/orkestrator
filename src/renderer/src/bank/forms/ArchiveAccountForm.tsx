import { DialogDescription, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { ReasonForm } from "@/core/lifecycle/ReasonForm";
import { ListBankAccountsDocument, useArchiveBankAccountMutation } from "../api/graphql";
import { asBankError } from "../errors";

/** Archive an account: read-only, never synced, out of the account list until unarchived. */
export const ArchiveAccountForm = (props: { id: string }) => {
  const [archive] = useArchiveBankAccountMutation({ refetchQueries: [ListBankAccountsDocument] });
  return (
    <ReasonForm
      header={
        <DialogHeader>
          <DialogTitle>Archive account</DialogTitle>
          <DialogDescription>
            An archived account is read-only and never synced, and leaves the account list (the Archived filter shows it). Unarchive it any time.
          </DialogDescription>
        </DialogHeader>
      }
      confirmLabel="Archive"
      errorTitle="Couldn't archive the account"
      onSubmit={(reason) => archive({ variables: { id: props.id, reason } }).catch((e) => Promise.reject(asBankError(e)))}
    />
  );
};
