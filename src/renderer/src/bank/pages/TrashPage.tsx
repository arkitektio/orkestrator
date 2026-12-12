import { useHasRoles } from "@/core/connection/roles";
import { PageLayout } from "@/core/layout/PageLayout";
import { TrashGrid } from "@/core/lifecycle/TrashGrid";
import {
  ListBankTrashesDocument,
  useListBankTrashesQuery,
  usePurgeBankTrashMutation,
  useRestoreBankTrashMutation,
} from "../api/graphql";
import { BANK_HELP } from "../help";

const LABELS = { "finance.MerchantLocation": "place", "finance.MerchantAlias": "alias" };

/** What was deleted: restorable until purged (admins purge; a daily job purges old trash). */
const TrashPage = () => {
  const { data, loading } = useListBankTrashesQuery({ fetchPolicy: "cache-and-network" });
  const canPurge = useHasRoles(["bank_admin"]);
  const [restore] = useRestoreBankTrashMutation({ refetchQueries: [ListBankTrashesDocument, "active"] });
  const [purge] = usePurgeBankTrashMutation({ refetchQueries: [ListBankTrashesDocument] });

  return (
    <PageLayout title="Trash" help={BANK_HELP.trash}>
      <TrashGrid
        rows={data?.trashes}
        loading={loading}
        labels={LABELS}
        canPurge={canPurge}
        onRestore={(id) => restore({ variables: { id } })}
        onPurge={(id) => purge({ variables: { id } })}
        emptyDescription="Nothing deleted. Deleted categories, rules, budgets, merchants and places wait here until purged."
      />
    </PageLayout>
  );
};

export default TrashPage;
