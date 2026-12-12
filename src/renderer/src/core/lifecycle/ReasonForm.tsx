import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { DialogFooter } from "@/core/ui/dialog";
import { Textarea } from "@/core/ui/textarea";
import { type ReactNode, useState } from "react";

/** A dialog asking for an optional reason, then doing `onSubmit` with it (archive, retire). `header` is the caller's DialogHeader. */
export const ReasonForm = ({
  header,
  confirmLabel,
  errorTitle,
  onSubmit,
}: {
  header: ReactNode;
  confirmLabel: string;
  errorTitle: string;
  onSubmit: (reason: string) => Promise<unknown>;
}) => {
  const { closeDialog } = useDialog();
  const [reason, setReason] = useState("");
  const { submit, submitting } = useDialogSubmit(() => onSubmit(reason.trim()), { errorTitle });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {header}
      <Textarea
        aria-label="Reason"
        placeholder="Why (optional)"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={3}
      />
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={closeDialog}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {confirmLabel}
        </Button>
      </DialogFooter>
    </form>
  );
};
