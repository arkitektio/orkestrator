import { useHasRoles } from "@/core/connection/roles";
import { PageLayout } from "@/core/layout/PageLayout";
import { TrashGrid } from "@/core/lifecycle/TrashGrid";
import {
  ListDokumentsTrashesDocument,
  useListDokumentsTrashesQuery,
  usePurgeDokumentsTrashMutation,
  useRestoreDokumentsTrashMutation,
} from "../api/graphql";
import { DOKUMENTS_HELP } from "../help";

/** Deleted files (with their documents and pages): restorable until purged. */
const TrashPage = () => {
  const { data, loading } = useListDokumentsTrashesQuery({ fetchPolicy: "cache-and-network" });
  const canPurge = useHasRoles(["dokuments_admin"]);
  const [restore] = useRestoreDokumentsTrashMutation({
    refetchQueries: "active",
    // The file list reads cache-first: drop its cached pages so it reads again.
    update: (cache) => {
      cache.evict({ fieldName: "files" });
      cache.gc();
    },
  });
  const [purge] = usePurgeDokumentsTrashMutation({ refetchQueries: [ListDokumentsTrashesDocument] });

  return (
    <PageLayout title="Trash" help={DOKUMENTS_HELP.trash}>
      <TrashGrid
        rows={data?.trashes}
        loading={loading}
        canPurge={canPurge}
        onRestore={(id) => restore({ variables: { id } })}
        onPurge={(id) => purge({ variables: { id } })}
        emptyDescription="Nothing deleted. Deleted files wait here, with their documents and pages, until purged."
      />
    </PageLayout>
  );
};

export default TrashPage;
