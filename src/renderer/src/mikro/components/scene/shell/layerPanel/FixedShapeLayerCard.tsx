import { memo, useState } from "react";
import { Collapsible, CollapsibleContent } from "@/core/ui/collapsible";
import { useStagedLayerMutation } from "../../platform/float/stagedMutation";
import {
  ProjectionMode,
  useUpdateIntensityLayerMutation,
  useUpdatePhasorLayerMutation,
  useUpdateRgbLayerMutation,
  UpdateIntensityLayerDocument,
  UpdateRgbLayerDocument,
  UpdatePhasorLayerDocument,
} from "@/mikro/api/graphql";

import { perfMonitor } from "../../platform/perf/perfMonitor";
import {
  CardSection,
  Segment,
  SegmentGroup,
  layerCardShellClasses,
} from "@/core/data/scene/layerui/cardControls";
import type { LayerState } from "../../platform/stores/sceneStore";
import { useSceneStore } from "../../platform/stores/sceneStore";
import { useViewStoreApi } from "../../platform/stores/viewStore";
import type { ChannelRenderNode, PhasorRenderNode, TransferFn } from "../../platform/model/renderGraph";
import { serializePhasorTransfer } from "../../platform/model/renderGraph";
import { TransferEditor } from "../../features/volume/rendergraph/RenderNodeEditor";
import { PhasorLayerEditor } from "./PhasorLayerEditor";
import { RgbChannelEditor } from "./RgbChannelEditor";
import { useLensRegistry } from "@/mikro/lib/lenses/useLensRegistry";
import { reportError, reportErrorAs } from "@/core/notify";
import { readGains, storedGains } from "./whiteBalance";
import { LayerRow } from "./LayerRow";
import { UnplannableNotice } from "./UnplannableNotice";
import { DeferredNotice } from "./DeferredNotice";
import { type LayerCardProps } from "./cardShell";

/**
 * The projection choices, in the order they escalate: two ways of taking the
 * brightest sample along z, then the two that actually integrate the volume.
 *
 * Short labels on purpose — `ATTENUATED_MIP` does not fit a 9px pill, and the
 * enum's spelling is not what a user calls it. The full meaning is the title.
 */
const PROJECTIONS: ReadonlyArray<{
  mode: ProjectionMode;
  label: string;
  title: string;
}> = [
  {
    mode: ProjectionMode.Mip,
    label: "MIP",
    title: "Maximum intensity: each pixel takes the brightest sample along z",
  },
  {
    mode: ProjectionMode.AttenuatedMip,
    label: "att. MIP",
    title:
      "Attenuated maximum intensity: samples are weighted by depth, so nearer structure dominates",
  },
  {
    mode: ProjectionMode.Volume,
    label: "volume",
    title: "Alpha volume rendering: samples along z are composited front-to-back",
  },
  {
    mode: ProjectionMode.Isosurface,
    label: "iso",
    title: "Isosurface: a surface is extracted at a threshold value",
  },
];

/**
 * The card for a FIXED-SHAPE lens layer — `IntensityLayer`, `RgbLayer`,
 * `PhasorLayer`.
 *
 * These have no render graph, so they get no graph editor: the recipe's shape
 * is declared by the type, and only its VALUES are editable. That is a simpler
 * card, not a poorer one — the graph editor's whole vocabulary (add a node,
 * change a blend, reparent) describes choices these types do not offer.
 *
 * The INTENSITY editor is the SAME one the graph editor mounts
 * (`TransferEditor`), reused rather than reimplemented — an intensity layer's
 * transfer is the identical `TransferFn`, tint included. What differs is only
 * where the edit is persisted: each type has its own `update*Layer` mutation,
 * because the generic `updateLayer` takes a `renderGraph` and none of these
 * has one.
 *
 * RGB does NOT share that editor, and `RgbChannelEditor`'s docblock argues
 * why at length: an RGB layer's question is which plane feeds which primary,
 * and almost everything a transfer editor offers — gamma, a curve, a colormap,
 * a per-plane window — is both unpersistable for it and enough to demote it
 * off its specialised material. It brings its own sections instead of a
 * "rendering" block.
 *
 * PHASOR brings its own sections too (`PhasorLayerEditor`). Its `phasorRender`
 * normalizes to the node the graph's `PhasorNodeEditor` edits, and it edits
 * that same node — but a graph node is a box among boxes, and a phasor layer
 * is its one node, so the card itself is the box.
 *
 * Live preview is a store write (the renderer reads `sceneStore.layers`); the
 * mutation is the explicit Save, exactly as the graph editor sequences it.
 */
export const FixedShapeLayerCard = memo(function FixedShapeLayerCard({
  layer,
  expanded,
  unplannable,
  onSelect,
  onUpdate,
  onFocus,
  onRemove,
}: LayerCardProps<LayerState>) {
  perfMonitor.countRender("FixedShapeLayerCard"); // no-op unless a perf recording is armed
  const updateStoreLayer = useSceneStore((s) => s.updateLayer);
  const viewApi = useViewStoreApi();
  const [dirty, setDirty] = useState(false);
  // Tracked apart from `dirty` so an unrelated edit (a gamma nudge) does not
  // write a projection: `layer.projection` READS as MIP when the server holds
  // null (layerModel), so sending it unconditionally would silently turn
  // "unset" into "explicitly MIP" on every save.
  const [projectionEdited, setProjectionEdited] = useState(false);
  // Tracked apart from `dirty` for the same reason: a plane is saved as a LENS
  // (a crop of the layer's lens at one channel), and finding or making three
  // of them is the only part of an rgb save that can cost a request. A window
  // or white-balance nudge must not pay it.
  const [planesEdited, setPlanesEdited] = useState(false);
  const registry = useLensRegistry();
  const [saveIntensity, { loading: savingIntensity }] = useStagedLayerMutation(useUpdateIntensityLayerMutation(), UpdateIntensityLayerDocument);
  const [saveRgb, { loading: savingRgb }] = useStagedLayerMutation(useUpdateRgbLayerMutation(), UpdateRgbLayerDocument);
  const [savePhasor, { loading: savingPhasor }] = useStagedLayerMutation(useUpdatePhasorLayerMutation(), UpdatePhasorLayerDocument);

  const handleSelect = () => onSelect(layer.id, expanded);
  const handleRemove = () => onRemove(layer.id);

  /**
   * Push edited sources into the store AND fold the primary's transfer onto the
   * flat fields, the same contract `useRenderGraphEditor.pushPreview` keeps: the
   * flat fields are DERIVED, never written by a panel on their own.
   */
  const pushChannels = (channels: ChannelRenderNode[]) => {
    // Live-preview tick: pulse the interaction flag so the volume renders
    // degraded during the drag and refines on release (viewStore docblock).
    viewApi.getState().markInteraction();
    const primary = channels[0]?.transfer;
    if (!dirty) setDirty(true); // same-value sets bail anyway; skip the call per tick
    updateStoreLayer({
      ...layer,
      channels,
      sources: channels,
      climMin: primary?.climMin ?? layer.climMin,
      climMax: primary?.climMax ?? layer.climMax,
      colormap: primary?.colormap ?? layer.colormap,
      color: primary?.color ?? layer.color,
      gamma: primary?.gamma ?? layer.gamma,
      intensityAxis: channels[0]?.intensityAxis ?? layer.intensityAxis,
    });
  };

  /**
   * The projection is a FIELD on the layer, not part of its transfer — which
   * is why it is a store write of its own rather than another `pushChannels`
   * fold. The renderer reads `layer.projection` (`BrickVolumeLayer`), so the
   * store write IS the live preview; `projectionMode` in `save()` is what
   * makes it outlive the session.
   */
  const setProjection = (mode: ProjectionMode) => {
    setDirty(true);
    setProjectionEdited(true);
    updateStoreLayer({ ...layer, projection: mode });
  };

  const setIntensityTransfer = (transfer: TransferFn) =>
    pushChannels([{ ...layer.channels[0], transfer }]);

  /**
   * ONE window for all three planes: an RGB image is three views of one
   * acquisition, so the editor edits the shared window and writes it to each.
   *
   * Only the window — never a gamma, a curve or a colormap. That is not a
   * simplification of the editor's output but the precondition of
   * `renderKind === "rgb"` (`platform/model/layerModel.ts`): identical clims,
   * no gamma, basis tints. The RGB editor offers none of them, so this can
   * only ever be handed the two values it copies.
   */
  const setRgbWindow = (climMin: number, climMax: number) =>
    pushChannels(
      layer.channels.map((channel) => ({
        ...channel,
        transfer: { ...channel.transfer, climMin, climMax },
      })),
    );

  /**
   * White balance: the three per-primary gains, carried as the planes' slot
   * opacities (`normalizeRgbLayer`). Opacity is a WINDOW scalar
   * (`channelDataSignature.ts`), so a gain drag takes the allocation-free
   * window path in both brick layers rather than a rebuild.
   */
  const setRgbWhiteBalance = (gains: readonly number[]) =>
    pushChannels(
      layer.channels.map((channel, i) => ({
        ...channel,
        transfer: { ...channel.transfer, opacity: gains[i] === 1 ? null : (gains[i] ?? null) },
      })),
    );

  /** All three plane indices at once — a preset moves two or three of them,
   *  and three separate writes would republish the layer mid-edit. */
  const setRgbPlanes = (indices: readonly number[]) => {
    setPlanesEdited(true);
    pushChannels(
      layer.channels.map((channel, i) => ({
        ...channel,
        intensityIndex: indices[i] ?? channel.intensityIndex,
      })),
    );
  };

  /**
   * The lens that IS one plane: the layer's own selection with the channel axis
   * at `index`. Found in the session registry when the scene already showed it
   * (every plane the layer loaded with was), made on the server otherwise.
   */
  const planeLens = (index: number): Promise<string> | null =>
    layer.intensityAxis
      ? registry.ensureChannelLens(
          layer.lens.dataset.id,
          layer.sourceSlices,
          layer.intensityAxis,
          index,
        )
      : null;

  const setPhasorNode = (node: PhasorRenderNode) => {
    viewApi.getState().markInteraction(); // same live-preview cadence as pushChannels
    setDirty(true);
    updateStoreLayer({
      ...layer,
      phasors: [node],
      sources: [node],
      colormap: node.transfer.colormap,
      climMin: node.transfer.intensity.climMin ?? layer.climMin,
      climMax: node.transfer.intensity.climMax ?? layer.climMax,
      gamma: node.transfer.intensity.gamma ?? layer.gamma,
    });
  };

  const persist = async () => {
    if (layer.__typename === "IntensityLayer") {
      const transfer = layer.channels[0]?.transfer;
      await saveIntensity({
        variables: {
          input: {
            id: layer.id,
            climMin: transfer?.climMin ?? null,
            climMax: transfer?.climMax ?? null,
            gamma: transfer?.gamma ?? null,
            colormap: transfer?.colormap ?? null,
            // The tint the shared `ColormapControl` edits alongside the ramp —
            // an intensity layer carries it as a field, so it persists here
            // rather than inside a serialized render graph.
            color: transfer?.color ?? null,
            // No channel: which one is drawn is the layer's lens, fixed when
            // the layer was made.
            // Only `UpdateIntensityLayerInput` carries this — the RGB and
            // phasor inputs have no `projectionMode`, which is why the control
            // below is gated on the typename rather than shown for all three.
            // Omitted unless picked: the input is a patch, so not sending it
            // leaves the server's value (null included) exactly as it was.
            ...(projectionEdited ? { projectionMode: layer.projection } : {}),
          },
        },
      });
    } else if (layer.__typename === "RgbLayer") {
      const [red, green, blue] = layer.channels;
      // Only when a plane moved: an untouched mapping is not re-sent, and the
      // input is a patch, so the server keeps the three lenses it has.
      let planes: { redLens: string; greenLens: string; blueLens: string } | null = null;
      if (planesEdited && red && green && blue) {
        const lenses = [red, green, blue].map((plane) => planeLens(plane.intensityIndex));
        if (lenses.every((lens): lens is Promise<string> => lens !== null)) {
          try {
            const [redLens, greenLens, blueLens] = await Promise.all(lenses);
            planes = { redLens, greenLens, blueLens };
          } catch (error) {
            // Keep the card dirty: nothing was saved, and the mapping the user
            // picked is still what the viewer shows.
            reportError(error, "Couldn't save the channel mapping");
            return;
          }
        }
      }
      await saveRgb({
        variables: {
          input: {
            id: layer.id,
            climMin: red?.transfer.climMin ?? null,
            climMax: red?.transfer.climMax ?? null,
            ...planes,
            // The planes' slot opacities ARE the white balance
            // (`normalizeRgbLayer`); neutral persists as null.
            whiteBalance: storedGains(
              readGains([red, green, blue].map((plane) => plane?.transfer.opacity ?? 1)),
            ),
          },
        },
      });
    } else {
      const phasor = layer.phasors[0];
      if (!phasor) return;
      await savePhasor({
        variables: {
          input: {
            id: layer.id,
            phasorAxis: phasor.phasorAxis,
            // No channel: the photons counted are the layer's lens', fixed
            // when the layer was made.
            harmonic: phasor.harmonic,
            transfer: serializePhasorTransfer(phasor.transfer),
          },
        },
      });
    }
    setDirty(false);
    setProjectionEdited(false);
    setPlanesEdited(false);
  };
  // A refused save keeps the card dirty: the viewer still shows the edit.
  const save = () => void persist().catch(reportErrorAs("Couldn't save the layer"));

  const saving = savingIntensity || savingRgb || savingPhasor;

  return (
    <Collapsible
      open={expanded}
      className={layerCardShellClasses(expanded, layer.visible === false)}
    >
      <LayerRow
        embedded
        compact
        layer={layer}
        isSelected={expanded}
        graphDirty={dirty}
        savingGraph={saving}
        onSaveGraph={save}
        onSelect={handleSelect}
        onUpdate={onUpdate}
        onFocus={onFocus}
        onRemove={handleRemove}
      />
      {unplannable && <UnplannableNotice layer={layer} info={unplannable} />}
      <DeferredNotice layerId={layer.id} />
      {/* Snap open, no height animation — same reason as the image card. */}
      <CollapsibleContent className="overflow-hidden">
        <div className="flex flex-col border-t border-foreground/10">
          {layer.__typename === "IntensityLayer" && (
            <CardSection
              title="projection"
              hint={
                layer.projection === ProjectionMode.Isosurface
                  ? "3D only — the surface's threshold is scene-wide, in Scene settings"
                  : "3D only — a 2D slice shows one plane whatever the mode"
              }
            >
              <SegmentGroup>
                {PROJECTIONS.map(({ mode, label, title }) => (
                  <Segment
                    key={mode}
                    active={layer.projection === mode}
                    title={title}
                    onClick={() => setProjection(mode)}
                  >
                    {label}
                  </Segment>
                ))}
              </SegmentGroup>
            </CardSection>
          )}
          {/* RGB brings its OWN sections (channels / exposure / source) rather
              than a "Rendering" block: what it edits is a mapping, and the
              one window is a consequence of that, not a transfer to tune. */}
          {layer.__typename === "RgbLayer" && layer.channels[0] && (
            <RgbChannelEditor
              layer={layer}
              onPlanes={setRgbPlanes}
              onWindow={setRgbWindow}
              onWhiteBalance={setRgbWhiteBalance}
            />
          )}
          {layer.__typename === "IntensityLayer" && layer.channels[0] && (
            <CardSection title="rendering">
              <TransferEditor
                layer={layer}
                transfer={layer.channels[0].transfer}
                onChange={setIntensityTransfer}
              />
            </CardSection>
          )}
          {layer.__typename === "PhasorLayer" && layer.phasors[0] && (
            <PhasorLayerEditor layer={layer} node={layer.phasors[0]} onChange={setPhasorNode} />
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
});
