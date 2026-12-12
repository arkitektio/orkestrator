import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Textarea } from "@/core/ui/textarea";
import { useState } from "react";

/** A dialog asking for an optional reason, then doing `onSubmit` with it (archive, retire). */
export const ReasonForm = ({
  title,
  description,
  confirmLabel,
  errorTitle,
  onSubmit,
}: {
  title: string;
  description: string;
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
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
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
