import { ReasonForm } from "@/core/lifecycle/ReasonForm";
import { ListFilesDocument, useArchiveFileMutation } from "../api/graphql";

/** Archive a file with its documents and pages: read-only and out of lists; its bytes move to the archive tier. */
export const ArchiveFileForm = (props: { id: string }) => {
  const [archive] = useArchiveFileMutation({ refetchQueries: [ListFilesDocument] });
  return (
    <ReasonForm
      title="Archive file"
      description="The file, its documents and pages become read-only and leave the lists (the Archived filter shows them); its bytes move to archive storage, slower to read. Unarchive it any time."
      confirmLabel="Archive"
      errorTitle="Couldn't archive the file"
      onSubmit={(reason) => archive({ variables: { id: props.id, reason: reason || null } })}
    />
  );
};
