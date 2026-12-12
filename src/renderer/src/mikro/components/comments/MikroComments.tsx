import { CommentThread } from "@/core/comments/CommentThread";
import { useHasRoles } from "@/core/connection/roles";
import { useSelf } from "@/core/connection/useSelf";
import { ErrorNote } from "@/core/ui/error-note";
import type { Object } from "@/core/types";
import {
  useCreateMikroCommentMutation,
  useDeleteMikroCommentMutation,
  useMikroCommentsForQuery,
  useResolveMikroCommentMutation,
  useUpdateMikroCommentMutation,
} from "../../api/graphql";
import { CURATOR_ROLES } from "../entity/features";

/**
 * What mikro keeps comments on (the server's `commentsFor`): things and kinds,
 * events, protocols, projects, the datasets and the shapes and their collections.
 */
export const COMMENT_IDENTIFIERS = [
  "@mikro/entity",
  "@mikro/entitykind",
  "@mikro/event",
  "@mikro/protocol",
  "@mikro/project",
  "@mikro/arraydataset",
  "@mikro/tabledataset",
  "@mikro/sparsedataset",
  "@mikro/scalardataset",
  "@mikro/annotation",
  "@mikro/annotationcollection",
  "@mikro/meshcollection",
  "@mikro/networkcollection",
] as const;

/** Who may write: annotators and up (the server checks again). */
const WRITER_ROLES = { anyOf: ["mikro_annotator", "mikro_editor", "mikro_curator", "mikro_admin"] } as const;

/** The threads on a mikro object: its page's Comments tab (the host's `comments` slot). */
export const MikroComments = ({ identifier, object }: { identifier: string; object: Object }) => {
  const variables = { identifier, object: object.id };
  const { data, loading, error } = useMikroCommentsForQuery({ variables, fetchPolicy: "cache-and-network" });
  // A reply lands under its parent, a delete takes replies along: the thread reads again.
  const refetchQueries = ["MikroCommentsFor"];
  const [create] = useCreateMikroCommentMutation({ refetchQueries });
  const [update] = useUpdateMikroCommentMutation();
  const [resolve] = useResolveMikroCommentMutation({ refetchQueries: [...refetchQueries, "MikroMentions"] });
  const [remove] = useDeleteMikroCommentMutation({ refetchQueries: [...refetchQueries, "MikroMentions", "ListMikroTrashes"] });
  const { userId } = useSelf();
  const canWrite = useHasRoles(WRITER_ROLES);
  const canModerate = useHasRoles(CURATOR_ROLES);

  return (
    <CommentThread
      comments={data?.commentsFor}
      loading={loading}
      error={error && !data ? <ErrorNote error={error} title="Couldn't load the comments" /> : undefined}
      me={userId}
      canWrite={canWrite}
      canModerate={canModerate}
      onCreate={(body, parent) => create({ variables: { input: { identifier, object: object.id, descendants: body, parent } } })}
      onUpdate={(id, body) => update({ variables: { input: { id, descendants: body } } })}
      onResolve={(id, resolved) => resolve({ variables: { input: { id, resolved } } })}
      onDelete={(id) => remove({ variables: { id } })}
    />
  );
};
