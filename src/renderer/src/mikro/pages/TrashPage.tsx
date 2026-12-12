import { useHasRoles } from "@/core/connection/roles";
import { PageLayout } from "@/core/layout/PageLayout";
import { TrashGrid } from "@/core/lifecycle/TrashGrid";
import { ListMikroTrashesDocument, useListMikroTrashesQuery, usePurgeMikroTrashMutation, useRestoreMikroTrashMutation } from "../api/graphql";
import { MIKRO_HELP } from "../help";

/** How mikro's models read on a trash card ("a mention", not "an instance mention"), by model name. */
const SAID: Record<string, string> = {
  Entity: "entity",
  EntityKind: "kind",
  InstanceMention: "mention",
  ClassMention: "label",
  EventParticipant: "participation",
  Relation: "relation",
  Placement: "placement",
  Comment: "comment",
};

/**
 * The model labels a trashing names (`<app>.<Model>`), said as mikro says them.
 * Built from the rows, since the app part of a label is the server's.
 */
const labelsOf = (rows: readonly { rootModel: string; contents: unknown }[] | undefined): Record<string, string> => {
  const labels: Record<string, string> = {};
  for (const row of rows ?? []) {
    const models = [row.rootModel, ...Object.keys(row.contents && typeof row.contents === "object" ? row.contents : {})];
    for (const model of models) {
      const said = SAID[model.split(".").pop() ?? model];
      if (said) labels[model] = said;
    }
  }
  return labels;
};

/** Deleted entities, kinds and comments, each with what went along: restorable until purged. */
const TrashPage = () => {
  const { data, loading } = useListMikroTrashesQuery({ fetchPolicy: "cache-and-network" });
  const canPurge = useHasRoles(["mikro_admin"]);
  const [restore] = useRestoreMikroTrashMutation({
    refetchQueries: "active",
    // Lists read cache-first: drop their cached pages so what came back is in them.
    update: (cache) => {
      cache.evict({ fieldName: "entities" });
      cache.evict({ fieldName: "entityKinds" });
      cache.evict({ fieldName: "instanceMentions" });
      cache.gc();
    },
  });
  const [purge] = usePurgeMikroTrashMutation({ refetchQueries: [ListMikroTrashesDocument] });

  return (
    <PageLayout title="Trash" help={MIKRO_HELP.trash}>
      <TrashGrid
        rows={data?.trashes}
        loading={loading}
        labels={labelsOf(data?.trashes)}
        canPurge={canPurge}
        onRestore={(id) => restore({ variables: { id } })}
        onPurge={(id) => purge({ variables: { id } })}
        emptyDescription="Nothing deleted. A deleted entity, kind or comment waits here, with everything that went with it, until purged."
      />
    </PageLayout>
  );
};

export default TrashPage;
