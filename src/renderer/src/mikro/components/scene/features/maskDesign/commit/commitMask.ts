import { intoScene } from "@/mikro/lib/scene/sceneLayerCache";
import {
  CreateLabelLayerDocument,
  CreateMaskDatasetDocument,
  type CreateLabelLayerMutation,
  type CreateMaskDatasetMutation,
} from "@/mikro/api/graphql";
import type { MikroClient } from "@/core/data/zarr/store/types";
import { lensRegistry } from "@/mikro/lib/lenses/lensRegistry";
import type { MaskGrid } from "../grid/maskGrid";
import { bakeNewMask, type BakeProgress } from "./bakeMask";
import { maskDatasetInput } from "./maskDatasetInput";
import { uploadZarrArray, type ZarrUploadProgress } from "./uploadZarr";

/**
 * Commit a NEW mask: bake → upload every level → register → draw it.
 *
 * Every level is its own datalayer store (level 0 is the dataset's `data`,
 * the rest its `scales`), uploaded sparse: only chunks holding an object.
 * The dataset is registered `derivedFrom` the image it was drawn on
 * (`maskDatasetInput.ts`), and a label layer over its whole lens joins the
 * scene the same way the mesh designer's commit adds its layer.
 *
 * Nothing is registered until every level has landed, so a failure leaves
 * at most unfinished stores, never a dataset with a missing level.
 */

export type MaskCommitProgress =
  | { stage: "baking"; bake?: BakeProgress }
  | { stage: "uploading"; level: number; levels: number; upload?: ZarrUploadProgress }
  | { stage: "registering" };

export type MaskCommitResult = { datasetId: string; lensId: string; layerId: string; name: string };

export const commitNewMask = async (opts: {
  client: MikroClient;
  datalayer: string;
  sceneId: string;
  grid: MaskGrid;
  chunks: ReadonlyMap<string, Uint32Array>;
  imageDatasetId: string;
  name: string;
  folder?: string | null;
  onProgress?: (progress: MaskCommitProgress) => void;
  signal?: AbortSignal;
}): Promise<MaskCommitResult> => {
  const { client, grid, onProgress, signal } = opts;
  if (opts.chunks.size === 0) throw new Error("Nothing to commit: the mask is empty.");

  onProgress?.({ stage: "baking" });
  const levels = await bakeNewMask({
    grid,
    chunks: opts.chunks,
    signal,
    onProgress: (bake) => onProgress?.({ stage: "baking", bake }),
  });
  if (levels[0].chunkCount === 0) throw new Error("Nothing to commit: the mask is empty.");

  const levelStores: string[] = [];
  for (const level of levels) {
    onProgress?.({ stage: "uploading", level: level.level, levels: levels.length });
    levelStores.push(
      await uploadZarrArray(client, opts.datalayer, level.files, {
        shape: level.shape,
        chunks: grid.chunks,
        signal,
        onProgress: (upload) => onProgress?.({ stage: "uploading", level: level.level, levels: levels.length, upload }),
      }),
    );
  }

  onProgress?.({ stage: "registering" });
  const created = (await client.mutate({
    mutation: CreateMaskDatasetDocument,
    variables: {
      input: maskDatasetInput({
        grid,
        levelStores,
        name: opts.name,
        imageDatasetId: opts.imageDatasetId,
        folder: opts.folder,
      }),
    },
  })) as { data?: CreateMaskDatasetMutation };
  const dataset = created.data?.createArrayDataset;
  if (!dataset) throw new Error("The server did not register the mask.");

  // A layer draws a LENS: the dataset's whole one, which the create answers
  // with and the registry finds if it did not.
  const lensId = dataset.fullLens?.id ?? (await lensRegistry(client).ensureWholeLens({ dataset: dataset.id }));
  const layer = (await client.mutate({
    mutation: CreateLabelLayerDocument,
    variables: { input: { scene: opts.sceneId, lens: lensId } },
    ...intoScene(opts.sceneId),
  } as unknown as Parameters<MikroClient["mutate"]>[0])) as { data?: CreateLabelLayerMutation };
  const layerId = layer.data?.createLabelLayer?.id;
  if (!layerId) throw new Error("The mask was registered but the scene refused a layer for it.");

  return { datasetId: dataset.id, lensId, layerId, name: dataset.name };
};
