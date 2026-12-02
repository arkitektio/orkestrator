import { Button } from "@/core/ui/button";
import { Eye, EyeOff, GitBranch, Radio, SquareDashed } from "lucide-react";
import { memo, useCallback, useMemo, useRef } from "react";
import {
  useUpdateAnnotationLayerMutation,
  type SceneLayerFragment,
  type UpdateAnnotationLayerInput,
  UpdateAnnotationLayerDocument,
} from "@/mikro/api/graphql";
import { useStagedLayerMutation } from "../../platform/float/stagedMutation";
import type { ColumnOptionSource } from "../../platform/layerui/ColumnOptionPicker";
import {
  ColorBySection,
  type DefaultColorRow,
  type EntriesPatch,
  type PickPatch,
} from "../../platform/layerui/entrySections";
import { useOptimisticLayerPatch } from "../../platform/layerui/useOptimisticLayerPatch";
import { resolveEntryInputs } from "../../platform/layerui/entryInputs";
import type { ColorByInputLike } from "../../platform/layerui/columnOptions";
import { useLensRegistry } from "@/mikro/lib/lenses/useLensRegistry";
import { useSceneAnnotations } from "./sceneVectors";
import { useRoiSelectionStore } from "./roiSelectionStore";
import {
  useSceneStore,
  type AnnotationLayerSessionState,
} from "../../platform/stores/sceneStore";
import {
  Badge,
  LayerCardShell,
  RowLabel,
  formatCount,
} from "@/core/data/scene/layerui/cardControls";
import { LENS_BUTTON, RemoveLayerButton } from "../../platform/layerui/LayerCardActions";
import { LensButton } from "../../platform/layerui/LensButton";
import { AnnotationList, AnnotationSelection } from "./AnnotationList";
import { partitionDerived } from "../../../../lib/annotations/derivedShapes";

/**
 * A compact card for an `AnnotationLayer` in the Layers panel.
 *
 * The card for the layer AND its shapes: what used to be the Annotations
 * sidebar tab lives here now (`AnnotationList`). The shapes selected in the
 * scene sit under the header whether the card is folded or not; every shape,
 * with its measure, actions and a go-to, is in the fold.
 *
 * The colour picker persists (`updateAnnotationLayer`): each shape takes the
 * row its `index` keys in a table of this collection. Every other control is a
 * SESSION-LOCAL patch (`patchSceneLayer`).
 *
 * "Live" is one of them. The layer's shapes are fetched once and never polled;
 * our own draws and deletes are written straight into that list. Live adds
 * everybody else's, over the collection's subscription — off by default, so a
 * scene nobody else is drawing in holds no socket subscription per layer.
 *
 * The "in view" count is the one thing here that a user cannot get anywhere
 * else, and it answers the question annotations actually provoke: shapes are
 * pinned to discrete coordinates, so a layer can be fully visible and still
 * draw nothing on the current slice. "0 / 5 in view" says that outright,
 * instead of leaving the layer looking broken.
 */

type AnnotationLayerVariant = Extract<
  SceneLayerFragment,
  { __typename: "AnnotationLayer" }
> &
  AnnotationLayerSessionState;

type AnnotationPatch = Omit<UpdateAnnotationLayerInput, "id">;

const DEFAULT_ROW: DefaultColorRow = {
  title: "Each shape's own stroke and fill",
  label: "own colours",
  detail: "as drawn",
  swatchCSS: "linear-gradient(90deg, #f59e0b, #3b82f6)",
};

/** Plural-aware kind caption: "3 rectangles", "1 point". */
const kindCaption = (kind: string, count: number): string => {
  const word = kind.toLowerCase();
  return `${count} ${count === 1 ? word : `${word}s`}`;
};

export const AnnotationLayerCard = memo(
  ({
    layer,
    expanded,
    onSelect,
    onRemove,
  }: {
    layer: AnnotationLayerVariant;
    /** Whether the card's controls are unfolded (`LayerCardShell`). */
    expanded: boolean;
    /** The panel's toggle — handed the current state, see `cardShell.tsx`. */
    onSelect: (id: string, currentlyExpanded: boolean) => void;
    onRemove?: (id: string) => void;
  }) => {
    const patchSceneLayer = useSceneStore((s) => s.patchSceneLayer);
    const hidden = layer.visible === false;
    const collection = layer.annotationCollection;
    const live = layer.liveAnnotations === true;
    const showDerived = layer.showDerivedAnnotations === true;

    // ---- the colour picker (persisted, like the network card's) ---------
    const [updateAnnotationLayer] = useStagedLayerMutation(
      useUpdateAnnotationLayerMutation(),
      UpdateAnnotationLayerDocument,
    );
    const registry = useLensRegistry();
    const toInput = useCallback(
      async (patch: AnnotationPatch): Promise<AnnotationPatch> => {
        if (!patch.colorBys) return patch;
        const { colorBys } = await resolveEntryInputs(registry, {
          colorBys: patch.colorBys as ColorByInputLike[],
        });
        return { ...patch, colorBys };
      },
      [registry],
    );
    const persist = useOptimisticLayerPatch<AnnotationPatch>(
      layer.id,
      updateAnnotationLayer,
      "[annotations]",
      toInput,
    );
    const pickerRef = useRef({ persist });
    pickerRef.current = { persist };
    const persistEntries = useCallback((patch: EntriesPatch) => {
      pickerRef.current.persist(patch as AnnotationPatch);
    }, []);
    const persistPick = useCallback((patch: PickPatch) => {
      pickerRef.current.persist(patch as AnnotationPatch);
    }, []);
    const source = useMemo<ColumnOptionSource | null>(
      () => (collection ? { kind: "annotation", annotationCollection: collection.id } : null),
      [collection],
    );

    // The renderer runs this exact query for the same collection, so this is
    // a read of the one cache entry every draw, delete and live event is
    // written into (`annotationCache.ts`), not a second fetch.
    // It does run on its own when the layer is HIDDEN (the renderer unmounts
    // then) — which is the point: the card still has to say what is in there.
    const annotations = useSceneAnnotations(collection?.id);

    // Shapes made from other shapes of this collection: hidden unless the layer
    // shows them, drawn as an overlay while their source's card is open.
    const partition = useMemo(() => partitionDerived(annotations ?? []), [annotations]);
    const derivedCount = partition.derived.length;
    const listed = showDerived ? annotations : partition.roots;

    const byKind = useMemo(() => {
      const counts = new Map<string, number>();
      for (const annotation of annotations ?? []) {
        counts.set(annotation.kind, (counts.get(annotation.kind) ?? 0) + 1);
      }
      // Commonest first: the shape the layer is mostly made of leads.
      return [...counts.entries()].sort((a, b) => b[1] - a[1]);
    }, [annotations]);

    // A SCALAR selector, deliberately: a layer's visible shapes are rewritten
    // whenever the z-plane moves, and subscribing to the objects would re-render
    // this card at scrub cadence (P17). A count only re-renders when it changes.
    const inView = useRoiSelectionStore((s) => s.visibleRois[layer.id]?.size ?? 0);

    const total = annotations?.length ?? 0;

    // The whole selection (a stable array, rewritten only on a selection
    // change), narrowed here: a selector that filtered would return a new
    // array on every store write, `visibleRois` included (P17).
    const selectedRois = useRoiSelectionStore((s) => s.selectedRois);
    const selectedHere = useMemo(
      () => selectedRois.filter((roi) => roi.layerId === layer.id),
      [selectedRois, layer.id],
    );
    const selectedIds = useMemo(
      () => new Set(selectedHere.map((roi) => roi.id)),
      [selectedHere],
    );

    return (
      <LayerCardShell
        icon={<SquareDashed className="h-3 w-3 text-warning" />}
        tile="bg-warning/15"
        title={
          collection?.name?.trim() ||
          (collection ? `Annotations ${collection.id}` : "Annotations (no collection)")
        }
        hidden={hidden}
        expanded={expanded}
        onToggle={() => onSelect(layer.id, expanded)}
        pinned={
          <AnnotationSelection
            annotations={annotations}
            selected={selectedHere}
            selectedTotal={selectedRois.length}
          />
        }
        // The one fact a user can get nowhere else, kept out from behind the
        // fold: shapes are pinned to discrete coordinates, so a fully visible
        // layer can still draw nothing on the current slice.
        badges={
          total > 0 ? (
            <span
              className={`shrink-0 font-mono text-[9px] ${
                inView === 0 ? "text-warning/80" : "text-foreground/50"
              }`}
              title={
                inView === 0
                  ? "None of this layer's shapes are on the current slice — scrub z or switch to 3D to see them"
                  : "Shapes currently drawn, of the layer's total"
              }
            >
              {formatCount(inView)} / {formatCount(total)}
            </span>
          ) : undefined
        }
        actions={
          <>
            <LensButton lens={layer.lens} className={LENS_BUTTON} />
            {collection && (
              <Button
                variant="ghost"
                size="icon"
                className={`h-5 w-5 shrink-0 ${
                  live ? "text-brand-light hover:text-brand-light" : "text-foreground/75 hover:text-foreground"
                }`}
                title={
                  live
                    ? "Live: shapes drawn, edited or deleted elsewhere appear as they happen. Click to stop following (session)"
                    : "Not live: only your own changes appear. Click to follow changes made elsewhere (session)"
                }
                aria-pressed={live}
                onClick={() => patchSceneLayer(layer.id, { liveAnnotations: !live })}
              >
                <Radio className="h-3 w-3" />
              </Button>
            )}
            {derivedCount > 0 && (
              <Button
                variant="ghost"
                size="icon"
                className={`h-5 w-5 shrink-0 ${
                  showDerived ? "text-brand-light hover:text-brand-light" : "text-foreground/75 hover:text-foreground"
                }`}
                title={
                  showDerived
                    ? `Showing the ${derivedCount} shape(s) made from other shapes (refined, converted, split, merged). Click to show them only over their source's card (session)`
                    : `${derivedCount} shape(s) made from other shapes are hidden; open a shape's card to see what was made from it. Click to draw them all (session)`
                }
                aria-pressed={showDerived}
                onClick={() => patchSceneLayer(layer.id, { showDerivedAnnotations: !showDerived })}
              >
                <GitBranch className="h-3 w-3" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5 shrink-0 text-foreground/75 hover:text-foreground"
              title={hidden ? "Show (session)" : "Hide (session)"}
              onClick={() => patchSceneLayer(layer.id, { visible: hidden })}
            >
              {hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            </Button>
            {onRemove && <RemoveLayerButton onRemove={() => onRemove(layer.id)} />}
          </>
        }
      >
        {/* ------------------------------------------------ shapes --------- */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-foreground/5 px-2 py-1.5">
          <RowLabel>shapes</RowLabel>
          {total === 0 ? (
            <span className="text-[9px] text-foreground/25">
              {annotations ? "empty — draw a shape to fill it" : "loading…"}
            </span>
          ) : (
            <>
              <span
                className={`font-mono text-[9px] ${
                  inView === 0 ? "text-warning/80" : "text-foreground/50"
                }`}
                title={
                  inView === 0
                    ? "None of this layer's shapes are on the current slice — scrub z or switch to 3D to see them"
                    : "Shapes currently drawn, of the layer's total"
                }
              >
                {formatCount(inView)} / {formatCount(total)} in view
              </span>
              {byKind.map(([kind, count]) => (
                <Badge key={kind} title={`${kind} annotations in this layer`}>
                  {kindCaption(kind, count)}
                </Badge>
              ))}
            </>
          )}
        </div>

        {source && (
          <ColorBySection
            source={source}
            colorBys={layer.colorBys ?? []}
            activeColorBy={layer.activeColorBy ?? null}
            persistEntries={persistEntries}
            persistPick={persistPick}
            defaultRow={DEFAULT_ROW}
          />
        )}

        {collection && annotations && annotations.length > 0 && (
          <AnnotationList layer={layer} annotations={listed ?? []} selectedIds={selectedIds} />
        )}

        {/* What the layer actually is: the collection it draws and the frame
            its vectors live in — the two facts that explain where the shapes
            land when the placement looks wrong. */}
        {collection && (
          <div className="flex flex-wrap items-center gap-1 border-t border-foreground/5 px-2 py-1">
            <Badge title="The annotation collection this layer draws">
              collection {collection.id}
            </Badge>
            <Badge title="The coordinate system the annotations' vectors are in">
              {collection.coordinateSystem.name}
            </Badge>
            {collection.description?.trim() && (
              <Badge title={collection.description}>described</Badge>
            )}
          </div>
        )}
      </LayerCardShell>
    );
  },
);
AnnotationLayerCard.displayName = "AnnotationLayerCard";
