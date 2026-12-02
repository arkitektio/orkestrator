import { Badge } from "@/core/ui/badge";
import { DetailLensFragment, useCreateSceneFromLensMutation } from "../../api/graphql";
import { describeLens, isWholeLens } from "../../lenses";
import { VisualizeControl } from "../visualize/VisualizeControl";

/**
 * Visualize a lens that is not an array: a table, a sparse matrix, a mesh, a
 * network or an annotation collection, whole or windowed. The server picks the
 * composition and the space (`VisualizeControl`); a scene in a space the lens
 * is registered into is the explicit lens bootstrap's, which nominates it.
 *
 * The array twin is `CreateSceneControl` (`arraydataset/DatasetBackdrop.tsx`),
 * which also knows how to stage a dataset with no lens at all.
 */
const CreateLensSceneControl = ({
  lens,
  onCreated,
}: {
  lens: DetailLensFragment;
  onCreated: (sceneId: string) => void;
}) => {
  const [createScene, { loading: staging }] = useCreateSceneFromLensMutation({
    // The lens nominates its first scene, and that nomination is all this kind
    // of lens can list — awaited, so the page finds the scene it is told about.
    refetchQueries: ["GetLens"],
    awaitRefetchQueries: true,
    onCompleted: (result) => onCreated(result.createSceneFromLens.id),
  });

  return (
    <VisualizeControl
      lens={lens.id}
      onScene={onCreated}
      stageSceneIn={(world) => createScene({ variables: { input: { lens: lens.id, world } } })}
      staging={staging}
      errorTitle="Couldn't visualize the lens"
    />
  );
};

/**
 * What the lens page shows where the renderer would be while a non-array lens
 * is in no scene: what it is, and the one action that follows from that.
 */
export const LensBackdrop = ({
  lens,
  onSceneCreated,
}: {
  lens: DetailLensFragment;
  onSceneCreated: (sceneId: string) => void;
}) => {
  const { info, title, selection, container } = describeLens(lens);
  const Icon = info.icon;

  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">
        <div className="flex flex-col items-center gap-2">
          <Icon className="h-6 w-6 text-muted-foreground" />
          <h2 className="text-lg font-semibold">{title}</h2>
          <div className="text-xs text-muted-foreground">{container.name}</div>
          {selection && (
            <div className="font-mono text-xs text-muted-foreground">{selection}</div>
          )}
          <Badge variant="outline" className="text-[0.625rem]">
            {info.label}
          </Badge>
        </div>

        <p className="text-sm text-muted-foreground">
          {isWholeLens(lens)
            ? "Not shown anywhere yet. Visualizing it makes a chart or a scene, whichever its axes call for."
            : "This lens is not shown anywhere yet. Visualizing it draws just the part its windows keep."}
        </p>

        <CreateLensSceneControl lens={lens} onCreated={onSceneCreated} />
      </div>
    </div>
  );
};
