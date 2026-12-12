import { DialogDescription, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { ReasonForm } from "@/core/lifecycle/ReasonForm";
import { useArchiveFileMutation } from "../api/graphql";

/** Archive a file with its documents and pages: read-only and out of lists; its bytes move to the archive tier. */
export const ArchiveFileForm = (props: { id: string }) => {
  const [archive] = useArchiveFileMutation({
    // The file list reads cache-first: drop its cached pages so it reads again.
    update: (cache) => {
      cache.evict({ fieldName: "files" });
      cache.gc();
    },
  });
  return (
    <ReasonForm
      header={
        <DialogHeader>
          <DialogTitle>Archive file</DialogTitle>
          <DialogDescription>
            The file, its documents and pages become read-only and leave the lists (the Archived filter shows them); its bytes move to archive storage, slower to read. Unarchive it any time.
          </DialogDescription>
        </DialogHeader>
      }
      confirmLabel="Archive"
      errorTitle="Couldn't archive the file"
      onSubmit={(reason) => archive({ variables: { id: props.id, reason: reason || null } })}
    />
  );
};
