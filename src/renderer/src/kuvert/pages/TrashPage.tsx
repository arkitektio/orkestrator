import { useHasRoles } from "@/core/connection/roles";
import { PageLayout } from "@/core/layout/PageLayout";
import { TrashGrid } from "@/core/lifecycle/TrashGrid";
import {
  ListKuvertTrashDocument,
  useListKuvertTrashQuery,
  usePurgeKuvertTrashMutation,
  useRestoreKuvertTrashMutation,
} from "../api/graphql";
import { KUVERT_HELP } from "../help";

const LABELS = { "mail.MailProvider": "provider" };

/**
 * Deleted categories, task lists, tasks and (admins) providers: restorable
 * until purged. Not the mail Trash folder; that lives on the mail server.
 */
const TrashPage = () => {
  const { data, loading } = useListKuvertTrashQuery({ fetchPolicy: "cache-and-network" });
  const canPurge = useHasRoles(["kuvert_admin"]);
  const [restore] = useRestoreKuvertTrashMutation({ refetchQueries: [ListKuvertTrashDocument, "active"] });
  const [purge] = usePurgeKuvertTrashMutation({ refetchQueries: [ListKuvertTrashDocument] });

  return (
    <PageLayout title="Recently deleted" help={KUVERT_HELP.trash}>
      <TrashGrid
        rows={data?.trash}
        loading={loading}
        labels={LABELS}
        canPurge={canPurge}
        onRestore={(id) => restore({ variables: { id } })}
        onPurge={(id) => purge({ variables: { id } })}
        emptyDescription="Nothing deleted. Deleted categories, task lists and tasks wait here until purged."
      />
    </PageLayout>
  );
};

export default TrashPage;
