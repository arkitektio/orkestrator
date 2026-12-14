import { outOfScene } from "@/mikro/lib/scene/sceneLayerCache";
import { isStagedLayerId, useStagedLayersStoreApi } from "../../platform/float/stagedLayerStore";
import { useDialog } from "@/core/dialogs/registry";
import { useDeleteLayerMutation, useReorderLayersMutation } from "@/mikro/api/graphql";
import type { SceneLayerFragment } from "../../platform/model/layerGuards";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { GripVertical } from "lucide-react";
import { SortableList, type SortableRowProps } from "@/core/dnd/SortableList";
import { restacked } from "./layerOrder";
import { reportErrorAs } from "@/core/notify";
import { LongCommitProfiler } from "../../platform/perf/commitProfiler";
import { perfMonitor } from "../../platform/perf/perfMonitor";
import { useSelectionStore } from "../../platform/stores/selectionStore";
import { LayerState, useSceneStore } from "../../platform/stores/sceneStore";
import { LAYER_CARDS, renderLayerCard, type AnyLayerCardEntry } from "./cardRegistry";
import { DesignStagingCard } from "../../features/meshDesign/ui/DesignStagingCard";
import { MaskStagingCard } from "../../features/maskDesign/ui/MaskStagingCard";
import { useViewerStore } from "../../platform/stores/viewerStore";
import { useBrickStore } from "../../features/bricks/store/brickSlice";
import { unplaceableReason } from "../../platform/model/layerModel";
import { UnplaceableNotice } from "./UnplaceableNotice";

const ADD_BUTTON =
  "rounded-full border border-foreground/10 bg-background/40 px-2 py-0.5 text-[10px] text-foreground/60 backdrop-blur-md transition-colors hover:border-foreground/20 hover:text-foreground/90";

// Viewport coverage is deliberately GONE from this panel (and from
// LayerViewRange entirely). It used to arrive as a bucketed Record and flow
// into each card as a `viewportPercent` prop — and a changing prop defeats
// `memo(LayerCard)`, so every bucket crossing during a zoom re-rendered the
// card's whole render-graph editor subtree (measured 54–174 ms commits, the
// sidebar's share of gesture jank).

const cardKey = (card: { key: string }) => card.key;

/**
 * A card that can be dragged to another place in the stack, by its grip only: the
 * card is draggable while the grip is held and not otherwise, so its sliders and
 * fields keep their own drags. The other cards part around it (framer's `layout`).
 */
const SortableCard = ({ row, children }: { row: SortableRowProps; children: ReactNode }) => {
  const node = useRef<HTMLElement | null>(null);
  const held = useRef(false);
  const attach = row.ref;
  const ref = useCallback(
    (element: HTMLElement | null) => {
      attach(element);
      node.current = element;
      // The engine marks a source draggable as it attaches; only the grip makes it so.
      if (element && !held.current) element.setAttribute("draggable", "false");
    },
    [attach],
  );
  const hold = () => {
    held.current = true;
    node.current?.setAttribute("draggable", "true");
    // Let go, or the drag it started ended: the card's own drags are its fields' again.
    const release = () => {
      held.current = false;
      node.current?.setAttribute("draggable", "false");
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("dragend", release, true);
    };
    window.addEventListener("pointerup", release, true);
    window.addEventListener("dragend", release, true);
  };
  return (
    <motion.div
      ref={ref}
      layout="position"
      transition={{ duration: 0.15 }}
      className="group/sortable pointer-events-auto relative min-w-0 pl-3 dragging:opacity-30"
    >
      <span
        title="Drag to restack: lower in the list draws on top"
        className="absolute left-0 top-1.5 cursor-grab rounded-sm text-foreground/0 transition-colors hover:text-foreground/80 active:cursor-grabbing group-hover/sortable:text-foreground/40"
        onPointerDown={hold}
      >
        <GripVertical className="h-3 w-3" />
      </span>
      {children}
    </motion.div>
  );
};

export const LayerControlPanel = ({
  sceneId,
  variant = "floating",
  kinds,
}: {
  sceneId: string;
  /** Only these layer kinds (`__typename`), and no add buttons. Left out, all. */
  kinds?: readonly string[];
  /**
   * Where the panel is hosted. "floating" is the in-viewport overlay stack
   * (pointer events opt back in per card, height bounded by the column);
   * "sidebar" fills a page-rail tab, which hands the panel a plain full-height
   * flex box and expects it to own its scroll.
   */
  variant?: "floating" | "sidebar";
}) => {
  perfMonitor.countRender("LayerControlPanel"); // no-op unless a perf recording is armed
  const { openDialog } = useDialog();
  const layers = useSceneStore((s) => s.layers);
  // Mesh layers are NOT in `layers`: that list is the normalized image
  // layers (pyramid + render graph). A mesh layer is consumed straight off
  // the polymorphic fragment, so the panel reads it from there.
  const sceneLayers = useSceneStore((s) => s.sceneLayers);
  const updateLayer = useSceneStore((s) => s.updateLayer);
  const selectedLayerId = useSelectionStore((s) => s.selectedLayerId);
  const setSelectedLayerId = useSelectionStore((s) => s.setSelectedLayerId);
  const fitToLayer = useViewerStore((s) => s.fitToLayer);
  // Rarely changes (only when the viability verdict flips) — P17-clean.
  const unplannableLayers = useBrickStore((s) => s.unplannableLayers);
  // Per-layer explicit open/closed, keyed by id. Absent = follow the
  // selection; present = the user has said otherwise for that card.
  const [expandOverrides, setExpandOverrides] = useState<Record<string, boolean>>({});

  // Deleting drops the layer from the cached scene, which the scene stores
  // reconcile from — the same store-free path layer creation uses.
  const [deleteLayer] = useDeleteLayerMutation();

  // Stable handlers so the memoized LayerCard actually skips re-render during a
  // pan/orbit. The zustand actions (setSelectedLayerId, updateLayer,
  // fitToLayer) are already stable refs; these wrap
  // them without capturing per-render values (selection is read via a ref).
  const stagedApi = useStagedLayersStoreApi();
  const selectedRef = useRef(selectedLayerId);
  selectedRef.current = selectedLayerId;

  // Toggling records an explicit choice for that card and moves the selection
  // with it (the 3D layer reads `selectedLayerId` for its highlight). Stable:
  // the card supplies its own current state, so nothing per-render is captured.
  const handleSelect = useCallback(
    (id: string, currentlyExpanded: boolean) => {
      setExpandOverrides((prev) => ({ ...prev, [id]: !currentlyExpanded }));
      setSelectedLayerId(currentlyExpanded ? null : id);
    },
    [setSelectedLayerId],
  );
  const handleClose = useCallback(
    () => setSelectedLayerId(null),
    [setSelectedLayerId],
  );
  const handleRemove = useCallback(
    (id: string) => {
      // Drop the selection first if it points at the layer being removed, so
      // the panel doesn't try to keep an unfolded editor for a gone layer.
      if (selectedRef.current === id) setSelectedLayerId(null);
      // A staged layer has no row to delete: removing it discards it.
      if (isStagedLayerId(id)) {
        stagedApi.getState().discard([id]);
        return;
      }
      void deleteLayer({ variables: { input: { id } }, ...outOfScene(sceneId, id) }).catch(
        reportErrorAs("Couldn't remove the layer"),
      );
    },
    [deleteLayer, sceneId, setSelectedLayerId, stagedApi],
  );

  // EVERY layer is listed, in scene order — the order NEVER changes while you
  // work. The list used to hide off-view layers behind a "+N off-view" toggle,
  // and then to sort by viewport coverage; both meant the panel's contents moved
  // as you panned, so the layer you were reaching for slid out from under the
  // cursor. Coverage still shows as a per-row badge, it just no longer decides
  // position.
  //
  // Which card each typename gets, and which of the store's two lists it reads,
  // is `cardRegistry.tsx`'s business — the panel owns ordering and chrome and
  // knows nothing about the cards themselves. It used to spell one
  // pre-partitioned array per typename here, which is what stopped scaling at
  // nine of them.
  //
  // Cards are in the SCENE'S order, back to front, whichever of the two lists
  // each is read from: the order is the user's now (drag a card by its grip,
  // `reorderLayers`), so a block order by kind would hide what they set.
  const cards = useMemo(() => {
    const entries: {
      key: string;
      rank: number;
      entry: AnyLayerCardEntry;
      layer: LayerState | SceneLayerFragment;
    }[] = [];
    // Normalized first, so a lens-backed card always edits the objects the
    // RENDERER reads. A layer appears exactly once: `source` on its registry
    // entry decides which list it is taken from, so the two passes cannot both
    // claim it.
    const wanted = (typename: string) => !kinds || kinds.includes(typename);
    for (const layer of layers) {
      if (!wanted(layer.__typename)) continue;
      const entry = LAYER_CARDS[layer.__typename];
      if (entry.source !== "layerState") continue;
      entries.push({ key: layer.id, rank: entry.rank, entry, layer });
    }
    for (const layer of sceneLayers) {
      if (!wanted(layer.__typename)) continue;
      const entry = LAYER_CARDS[layer.__typename];
      if (entry.source !== "fragment") continue;
      entries.push({ key: layer.id, rank: entry.rank, entry, layer });
    }
    // Staged layers (a float's, saved nowhere) are not listed: their cards are
    // drawn inline in the float that staged them.
    const position = new Map(sceneLayers.map((layer, index) => [layer.id, index]));
    const at = (key: string) => position.get(key) ?? Number.MAX_SAFE_INTEGER;
    const sorted = entries.sort((a, b) => at(a.key) - at(b.key));
    return { saved: sorted.filter((card) => !isStagedLayerId(card.key)) };
  }, [layers, sceneLayers, kinds]);

  // A card dropped somewhere else in the list restacks the scene: the server
  // takes every saved layer, back to front, and answers with the new order,
  // which rewrites the cached scene's list (the stores reconcile from it). The
  // optimistic answer moves the card the moment it is let go.
  const [reorderLayers] = useReorderLayersMutation();
  const handleReorder = useCallback(
    (id: string, to: number) => {
      const saved = sceneLayers.filter((layer) => !isStagedLayerId(layer.id));
      const next = restacked(
        saved.map((layer) => layer.id),
        cards.saved.map((card) => card.key),
        id,
        to,
      );
      if (!next) return;
      const typename = new Map(saved.map((layer) => [layer.id, layer.__typename]));
      void reorderLayers({
        variables: { input: { scene: sceneId, layers: next } },
        optimisticResponse: {
          reorderLayers: {
            __typename: "Scene",
            id: sceneId,
            layers: next.map((layerId, order) => ({
              __typename: typename.get(layerId)!,
              id: layerId,
              order,
            })),
          },
        },
      }).catch(reportErrorAs("Couldn't reorder the layers"));
    },
    [sceneLayers, cards, reorderLayers, sceneId],
  );

  // NO auto-expand: unfolding used to be space-derived (`fitsExpanded`), which
  // meant a rail resize could pop every editor open at once — mounting every
  // card's full render-graph editor subtree in a single commit and making
  // every subsequent layers-store write walk all of them. Cards open only on
  // an explicit click (or the selection), one at a time.
  const isExpanded = (id: string) => expandOverrides[id] ?? id === selectedLayerId;

  type Card = (typeof cards.saved)[number];
  const renderCard = ({ key, entry, layer }: Card) => {
    // The row IS the button: selecting it unfolds the editor inline within
    // the same card (one border around header + body), rather than popping a
    // separate flyout window.
    const common = {
      expanded: isExpanded(key),
      unplannable: unplannableLayers[key],
      onSelect: handleSelect,
      onUpdate: updateLayer,
      onFocus: fitToLayer,
      onRemove: handleRemove,
      onClose: handleClose,
    };
    // A layer without a server placement (`asAffine` null) is not on the
    // canvas at all — say so under its card, for every kind, in the one place
    // that sees every kind.
    const unplaceable = unplaceableReason(layer);
    return unplaceable ? (
      <div className="flex flex-col">
        {renderLayerCard(entry, layer, common)}
        <UnplaceableNotice reason={unplaceable} />
      </div>
    ) : (
      renderLayerCard(entry, layer, common)
    );
  };

  return (
    // `@container/layers`: the panel sizes itself to whatever hosts it — the
    // page rail is user-resizable from 10% to 80% of the window — and the list
    // answers to THAT width, not the viewport's. No media queries: the same
    // component in the narrow in-viewport column and in a dragged-open sidebar
    // lays itself out from its own box.
    <LongCommitProfiler id="layers-panel">
    <div
      className={
        variant === "sidebar"
          ? "@container/layers flex h-full min-h-0 flex-col p-2"
          : "@container/layers pointer-events-none flex min-h-0 flex-1 flex-col items-stretch"
      }
    >
      <div
        className={
          variant === "sidebar"
            ? "flex min-h-0 flex-1 flex-col overflow-y-auto"
            : "pointer-events-auto flex max-h-full flex-col overflow-y-auto"
        }
      >
        {/* The uncommitted design session, staged where layers live: it
            renders in the scene like a layer, so it is managed like one.
            Session-local — renders null outside a design session. */}
        <DesignStagingCard />
        <MaskStagingCard />
        {/* One column while narrow; a wide rail unfolds into two and then three
            so the cards stay readable instead of stretching to a full page
            width. `items-start` keeps an unfolded card from dragging its row
            mates taller. */}
        {/* The cards and nothing else: their places are measured from this box. */}
        <SortableList
          items={cards.saved}
          getId={cardKey}
          onReorder={handleReorder}
          className="grid grid-cols-1 items-start gap-1 @2xl/layers:grid-cols-2 @5xl/layers:grid-cols-3"
        >
          {(card, row) => <SortableCard row={row}>{renderCard(card)}</SortableCard>}
        </SortableList>

        {!kinds && (
        <div className="mt-1 flex items-center gap-1 self-end">
          {/* What was made from (or into) the scene's data, off its lineage graph. */}
          <button
            className={ADD_BUTTON}
            onClick={() => openDialog("addderived", { scene: sceneId })}
          >
            + Add derived
          </button>
          <button
            className={ADD_BUTTON}
            onClick={() =>
              openDialog("addlayer", { scene: sceneId })
            }
          >
            + Add layer
          </button>
        </div>
        )}
      </div>
    </div>
    </LongCommitProfiler>
  );
};
