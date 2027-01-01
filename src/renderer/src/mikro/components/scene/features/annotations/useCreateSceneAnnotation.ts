import { useCallback } from "react";
import { reportError } from "@/core/notify";
import {
  AnnotationKind,
  useCreateAnnotationMutation,
  useCreateSceneAnnotationMutation,
  type CreateAnnotationMutation,
} from "@/mikro/api/graphql";
import { spatialAxisTriple } from "@/core/data/scene/coords/transformGraph";
import { viewToWorldPoint, type ViewAxes } from "@/core/data/scene/coords/viewAxes";
import { unremapViewPoint } from "../../platform/model/displayRemap";
import { upsertSceneAnnotation } from "../../../../lib/annotations/annotationCache";
import { judgedSources } from "./judgedSources";
import { inSceneOrder, toStoredVector } from "./sceneVectors";
import { useRoiDrawingStoreApi } from "./roiDrawingStore";
import { useRoiSelectionStoreApi } from "./roiSelectionStore";
import { useModeStoreApi } from "../../platform/stores/modeStore";
import { useSceneStoreApi } from "../../platform/stores/sceneStore";
import { useViewerStoreApi } from "../../platform/stores/viewerStore";
import { layerLensPartner, pairLayerId } from "./hover/annotationActionTarget";
import { primeCardDescriptors } from "./hover/primeCardDescriptors";
import { useSceneEventsApi } from "../../platform/events/sceneEvents";
import { descriptorsOf } from "@/core/smart/structure";
import { useMarkDrawn } from "./marking/useMarkDrawn";

export type CreatedSceneAnnotation = CreateAnnotationMutation["createAnnotation"];

/** Draws counted as they start, and per scene the latest one that was saved: saves answer in any order. */
let started = 0;
const latestSaved = new WeakMap<object, number>();

/**
 * The one path that persists an annotation into the scene, shared by the
 * shape drawer (`RoiDrawer`), the probe's shift+click save (brick layers) and
 * the probe panel. Vectors are scene WORLD coordinates — the scene's
 * annotation collection is registered into the world by identity, so there is
 * no world→voxel inversion. They are taken and answered as `[x, y, z]` and
 * sent in the collection's axis order, one component per spatial axis of the
 * world (`sceneVectors.ts`).
 *
 * `followed` names the layers the geometry was read from (a traced edge, a
 * probed point); what else was on screen is read here (`judgedSources`).
 *
 * A confirmed annotation is auto-selected (single selection), so the selected
 * ROI panel starts its attribute lookups the moment the server answers.
 *
 * This hook is mounted by the hot brick layer components, which otherwise
 * avoid reactive store subscriptions — so it must not subscribe either. All
 * scene state is read lazily via the store API at call time.
 *
 * With a lens under the probe, the draw also asks what the shape's card will
 * (`CreateSceneAnnotation`: its descriptors, and its crop's of that lens) and
 * writes the answer where the card reads it, so the card that opens on the new
 * shape lists its actions without a request of its own.
 */
export const useCreateSceneAnnotation = () => {
  const sceneStoreApi = useSceneStoreApi();
  const roiSelectionApi = useRoiSelectionStoreApi();
  const viewerStoreApi = useViewerStoreApi();
  const events = useSceneEventsApi();
  const drawingApi = useRoiDrawingStoreApi();
  const modeApi = useModeStoreApi();
  const [createAnnotation] = useCreateAnnotationMutation();
  const [createWithCut] = useCreateSceneAnnotationMutation();
  const markDrawn = useMarkDrawn();

  const createSceneAnnotation = useCallback(
    async (
      kind: AnnotationKind,
      worldVectors: [number, number, number][],
      followed: readonly string[] = [],
    ): Promise<CreatedSceneAnnotation | null> => {
      // As of the draw: by the time it is saved the tool may be anybody's.
      const order = ++started;
      const heldFor = modeApi.getState().interactionMode === "ANNOTATE" ? drawingApi.getState().toolHeldFor : null;
      try {
        const { id: sceneId, transformContext, displayRemap, sceneLayers } = sceneStoreApi.getState();
        // The drawing space copies the world's axes, so the world says how
        // many components a vertex has: two on a plane, three in a volume.
        const spaceRank = spatialAxisTriple(transformContext.worldCoordinateSystem).filter(
          (axis) => axis !== null,
        ).length;
        // Drawn on screen, stored in the world: back through the display
        // remap (drawn stretched, stored where it physically is), then from
        // the view's order.
        const view = transformContext.viewAxes as ViewAxes | null | undefined;
        const vectors = worldVectors.map((vector) =>
          toStoredVector(
            viewToWorldPoint(unremapViewPoint(vector, displayRemap, view), view),
            spaceRank || 3,
          ),
        );
        const drawsCollection = (collectionId: string | undefined) =>
          sceneStoreApi
            .getState()
            .sceneLayers.some(
              (layer) =>
                layer.__typename === "AnnotationLayer" &&
                layer.annotationCollection?.id === collectionId,
            );
        // The lens the card will run with: the data layer's, by the card's own rule.
        const layers = sceneStoreApi.getState().layers;
        const { dataLayerId } = viewerStoreApi.getState();
        const lens = layerLensPartner(pairLayerId(null, dataLayerId, layers), layers);
        // A person drew it: JUDGED, and `judgedFrom` stores what they had in front of
        // them -- a fact of the draw, not geometry (that is `relatedTo`).
        const input = {
          scene: sceneId,
          kind,
          vectors,
          judgedFrom: judgedSources({ sceneId, sceneLayers, layers, followed, dataLayerId }),
        };
        const options = {
          // Annotating the scene mints its annotation collection, the
          // collection's registration into the world AND the AnnotationLayer
          // that draws it — but only on first use. Until that layer exists
          // there is nothing to render the shape, so the first annotation has
          // to refetch the scene itself, once.
          refetchQueries: ({ data }: { data?: CreateAnnotationMutation | null }) =>
            drawsCollection(data?.createAnnotation.collection.id) ? [] : ["GetScene"],
          awaitRefetchQueries: false,
        };
        const result = lens
          ? await createWithCut({
              variables: { input, lens: lens.id },
              update: (cache, { data }) => {
                const drawn = data?.createAnnotation;
                if (!drawn) return;
                upsertSceneAnnotation(cache, drawn.collection.id, drawn);
                primeCardDescriptors(cache, drawn, lens.id);
              },
              ...options,
            })
          : await createAnnotation({
              variables: { input },
              // The answer IS the new shape: write it into its collection's list
              // instead of fetching the whole list again (`annotationCache.ts`).
              // In stored order, as the cache holds every shape.
              update: (cache, { data }) => {
                const drawn = data?.createAnnotation;
                if (drawn) upsertSceneAnnotation(cache, drawn.collection.id, drawn);
              },
              ...options,
            });
        const answered = result.data?.createAnnotation ?? null;
        if (!answered) return null;
        const created = inSceneOrder(answered);
        // Armed with a marking target: the shape is said to be it ("soma of Neuron 7").
        markDrawn(answered.id, answered.kind);

        // Whoever composed this scene hears of it (`sceneHost.useSceneEvents`).
        // A draw on a lens also carries the lens and the descriptors the server
        // answered with; without one, the shape alone.
        const selected = order > (latestSaved.get(events) ?? 0);
        if (selected) latestSaved.set(events, order);
        events.publishDrawn({
          annotation: answered.id,
          kind: answered.kind,
          descriptors: "descriptors" in answered ? descriptorsOf(answered.descriptors) : undefined,
          lens: lens?.id,
          heldFor: heldFor ?? undefined,
          selected,
        });
        // A shape drawn after this one is already the selection: leave it, and its card.
        if (!selected) return created;

        // Auto-select the confirmed annotation. On the very first annotation
        // the AnnotationLayer does not exist yet (GetScene refetch in flight)
        // — layerId stays "" here, and the layer REPAIRS the entry when it
        // mounts (`features/annotations/selectionRepair.ts`). That repair is not cosmetic:
        // the info panel resolves the collection matrix by layerId, so an
        // unrepaired "" leaves it with no anchor and parks it in the corner.
        // The highlight itself matches by annotation id and lands either way,
        // and attribute lookups only need the system and vectors below.
        const annotationLayer = sceneStoreApi
          .getState()
          .sceneLayers.find(
            (layer) =>
              layer.__typename === "AnnotationLayer" &&
              layer.annotationCollection?.id === created.collection.id,
          );
        const system =
          created.coordinateSystem ??
          (annotationLayer?.__typename === "AnnotationLayer"
            ? annotationLayer.annotationCollection?.coordinateSystem
            : null) ??
          null;
        const roi = {
          id: created.id,
          layerId: annotationLayer?.id ?? "",
          name: created.name,
          kind: created.kind,
          systemId: system?.id ?? null,
          axisNames: (system?.axes ?? []).map((axis) => axis.name),
          vectors: created.vectors ?? [],
          coordinates: created.coordinates ?? [],
        };
        roiSelectionApi.getState().selectOnlyRoi(roi);
        // A shape just drawn is the one to act on: open its card, as a click
        // on it would (`hover/AnnotationHoverCard`), at its box corner.
        // Not for a point: placing points is a run of clicks, and a menu
        // after each would sit in the way of the next.
        if (kind !== AnnotationKind.Point) roiSelectionApi.getState().openRoiMenu(roi);
        return created;
      } catch (err) {
        // The drawn shape is gone with the failed write: say why.
        reportError(err, { title: "Couldn't save the annotation", id: "create-scene-annotation" });
        return null;
      }
    },
    [createAnnotation, createWithCut, sceneStoreApi, viewerStoreApi, roiSelectionApi, events, markDrawn, drawingApi, modeApi],
  );

  const createPointAnnotation = useCallback(
    (worldPos: [number, number, number], layerId: string) =>
      createSceneAnnotation(AnnotationKind.Point, [worldPos], [layerId]),
    [createSceneAnnotation],
  );

  return { createSceneAnnotation, createPointAnnotation };
};
