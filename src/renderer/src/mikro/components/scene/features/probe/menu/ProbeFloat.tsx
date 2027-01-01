import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BoxesIcon,
  CrosshairIcon,
  EyeIcon,
  FocusIcon,
  GaugeIcon,
  ShapesIcon,
  XIcon,
  ZoomInIcon,
} from "lucide-react";

import type { SmartSectionSelection } from "@/core/smart/extensions/section";
import { reportError } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { labelBackground } from "@/mikro/components/labels/labelObjects";
import { useZoomToLabel } from "@/mikro/components/labels/useLabelObjects";

import { FloatMenu, type FloatMenuEntry } from "../../../platform/float/FloatMenu";
import { FloatRunMenu } from "../../../platform/float/FloatRunMenu";
import { SceneFloat } from "../../../platform/float/SceneFloat";
import { useOptionalSceneFloatStoreApi } from "../../../platform/float/floatStore";
import { clickFloatAnchor } from "../../../platform/float/pointFloatAnchor";
import { layerDisplayLabel } from "../../../platform/layerui/layerIdentity";
import { isLabelLayerState, type LayerState } from "../../../platform/model/layerModel";
import { selectionsFor } from "../../../platform/model/worldSelections";
import { formatAnnotationKind } from "../../../platform/model/selectionFormat";
import { readInfoLayers } from "../../../platform/probe/infoReadings";
import { probeAxisCoords } from "../../../platform/probe/probeCoords";
import { effectiveHitLayerId } from "../../../platform/probe/probeTargeting";
import type { ProbeResult } from "../../../platform/probe/probeTypes";
import { formatProbeValue } from "../../../platform/probe/valueFormat";
import { useModeStoreApi } from "../../../platform/stores/modeStore";
import { useSceneStore, useSceneStoreApi } from "../../../platform/stores/sceneStore";
import { useViewerStoreApi } from "../../../platform/stores/viewerStore";
import { AnnotationFloatMenu } from "../../annotations/hover/AnnotationFloatMenu";
import { useRoiSelectionStoreApi, type VisibleRoi } from "../../annotations/roiSelectionStore";
import { useCreateSceneAnnotation } from "../../annotations/useCreateSceneAnnotation";
import { useBrickStoreApi } from "../../bricks/store/brickSlice";
import { LayerRunMenu, layerRunIcon, layerRunTitle, useLayerRunCut } from "../../layerRun/LayerRunMenu";
import type { LayerRunSnapshot } from "../../layerRun/layerRunSnapshot";
import { StagedPane, useFloatStaging, type FloatStaging } from "../../staging/FloatStaging";
import { FloatStagingScope } from "../../staging/StageToggle";
import { ReadingBlock } from "../ProbePanel";
import { createProbePinning, infoReadContext } from "../probePinning";
import { useProbeMenuStore, useProbeMenuStoreApi, type ProbeMenuRequest } from "./probeMenuSlice";

/** Everything that runs on a mesh collection: the menu its right-click opened. */
const ALL_SECTIONS: SmartSectionSelection = {};

/** While a value is still loading, read again this often, for this long. */
const REREAD_MS = 250;
const REREAD_FOR_MS = 4000;

const NO_SNAPSHOT: LayerRunSnapshot = {
  displayMode: "2D",
  currentZ: 0,
  cropBox: null,
  dimSelections: {},
  worldSelections: {},
  layerAxisInstants: {},
};

/**
 * "What is here?" — the float a double-click or a right-click on the canvas
 * opens at that pixel (`shell/SceneProbeMenu`), anchored to the world point
 * so it follows the camera. One row per thing that is there, each drilling
 * into that thing's own menu:
 *
 * - **In the scene**: what a run from here staged, to keep or discard.
 * - **Values**: every visible layer's reading at the point, with "Pin probe
 *   point" and "Mark point".
 * - **One row per shape overlapping the point** (`roisAtPoint`), the most
 *   specific first: its own menu (`AnnotationFloatMenu`: what it is, Run,
 *   Derived, Details). A shape under another one is reachable here, which a
 *   click on the canvas never could.
 * - **Zoom to the mask object** under the pixel.
 * - **The mesh** under the pixel: what runs on its collection.
 * - **The layer** the scene runs on: what runs on the slice (2D) or the
 *   selection (3D) on screen, what was made from it, what the cut keeps
 *   (`LayerRunMenu`). Typing on the root lands here.
 * - **Center view here** (3D): the orbit pivots on the point.
 *
 * One float at a time: a shape's card or a mesh's replaces it, and it closes
 * like theirs (×, Escape, a press outside), discarding what nobody kept.
 */
export const ProbeFloat = () => {
  const request = useProbeMenuStore((s) => s.probeMenu);
  if (!request) return null;
  return <OpenProbeFloat key={request.serial} request={request} />;
};

const OpenProbeFloat = ({ request }: { request: ProbeMenuRequest }) => {
  const menuApi = useProbeMenuStoreApi();
  const close = useCallback(() => menuApi.getState().closeProbeMenu(request.serial), [menuApi, request.serial]);

  // Another float opened (a shape's card, a mesh's): this one goes.
  const selectionApi = useRoiSelectionStoreApi();
  const floatApi = useOptionalSceneFloatStoreApi();
  useEffect(() => {
    const offShape = selectionApi.subscribe((state) => {
      if (state.menuRoi) close();
    });
    const offMesh = floatApi?.subscribe((state) => {
      if (state.target) close();
    });
    return () => {
      offShape();
      offMesh?.();
    };
  }, [selectionApi, floatApi, close]);

  const owner = `probe:${request.serial}`;
  const staging = useFloatStaging(owner);
  const [pane, setPane] = useState<string | null>(null);
  const anchor = useMemo(() => clickFloatAnchor(request.anchor), [request.anchor]);
  const readings = useMenuReadings(request.hit);
  const coords = usePointCoords(readings);

  return (
    // Around the whole float: whatever an action run from here returns is
    // staged under it, and closing it discards what nobody kept.
    <FloatStagingScope owner={owner}>
      <SceneFloat
        anchor={anchor}
        expanded
        dismissable
        onDismiss={close}
        // A double-click or right-click elsewhere re-opens it there: that is the answer.
        sceneClaim={() => menuApi.getState().probeMenu}
        button={
          <span
            // -1px: the surface's border is inside the 24px the avatar fills.
            className="-m-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground"
            aria-label="Here"
          >
            <CrosshairIcon className="h-3.5 w-3.5" />
          </span>
        }
        header={
          <>
            <span className="min-w-0 flex-1 truncate text-xs">
              <span className="font-medium">Here</span>
              {coords && <span className="tabular-nums text-muted-foreground">{` · ${coords}`}</span>}
            </span>
            <Button variant="ghost" size="icon-xs" className="mr-0.5" aria-label="Close" onClick={close}>
              <XIcon />
            </Button>
          </>
        }
      >
        <ProbeFloatMenu
          request={request}
          readings={readings}
          staging={staging}
          pane={pane}
          onPaneChange={setPane}
          onClose={close}
        />
      </SceneFloat>
    </FloatStagingScope>
  );
};

const roiPaneId = (roi: VisibleRoi) => `roi:${roi.id}`;

const ProbeFloatMenu = ({
  request,
  readings,
  staging,
  pane,
  onPaneChange,
  onClose,
}: {
  request: ProbeMenuRequest;
  readings: readonly ProbeResult[];
  staging: FloatStaging;
  pane: string | null;
  onPaneChange: (pane: string | null) => void;
  onClose: () => void;
}) => {
  const staged = staging.entries.length;
  const layerRun = request.layerRun;
  const cut = useLayerRunCut(layerRun?.layerId ?? "", layerRun?.snapshot ?? NO_SNAPSHOT);
  const layerNames = useSceneStore((s) => JSON.stringify(s.layers.map((layer) => [layer.id, layerDisplayLabel(layer)])));
  const layerName = useMemo(() => new Map(JSON.parse(layerNames) as [string, string][]), [layerNames]);

  // The shape whose pane is open is the selection, and its card's: its
  // Derived toggles draw over it (`cardRoi`), as on its own card.
  const selectionApi = useRoiSelectionStoreApi();
  const openRoi = request.rois.find((roi) => roiPaneId(roi) === pane) ?? null;
  useEffect(() => {
    if (!openRoi) return;
    const selection = selectionApi.getState();
    selection.selectOnlyRoi(openRoi);
    selection.setCardRoi({ id: openRoi.id, layerId: openRoi.layerId });
    return () => selectionApi.getState().setCardRoi(null, openRoi.id);
  }, [openRoi, selectionApi]);

  const hitLayerId = useHitLayerId();
  const lead = readings.find((reading) => reading.layerId === hitLayerId) ?? readings[0];
  const leadValue = lead?.values[0];

  const sceneApi = useSceneStoreApi();
  const zoomToLabel = useZoomToLabel();
  const maskObject = useMemo(
    () => request.maskObject ?? maskObjectIn(readings, sceneApi.getState().layers),
    [request.maskObject, readings, sceneApi],
  );

  const roiRows: FloatMenuEntry[] = request.rois.map((roi) => ({
    id: roiPaneId(roi),
    label: roi.name ? `${formatAnnotationKind(roi.kind)} · ${roi.name}` : formatAnnotationKind(roi.kind),
    icon: ShapesIcon,
    hint: layerName.get(roi.layerId),
    content: ({ typed }) => <NestedShapeMenu roi={roi} staging={staging} typed={typed} />,
  }));

  const entries: FloatMenuEntry[] = [
    {
      id: "staged",
      label: "In the scene",
      icon: EyeIcon,
      accent: true,
      hidden: staged === 0,
      hint: `${staged} not saved`,
      content: () => <StagedPane staging={staging} />,
    },
    {
      id: "values",
      label: "Values",
      icon: GaugeIcon,
      hidden: !request.hit,
      hint:
        readings.length === 0
          ? "none here"
          : leadValue
            ? leadValue.value === null
              ? "…"
              : formatProbeValue(leadValue.value, lead.dtype)
            : undefined,
      content: () => <ValuesPane readings={readings} onDone={onClose} />,
    },
    {
      id: "mask-object",
      label: maskObject ? `Zoom to object ${maskObject.label}` : "",
      icon: ZoomInIcon,
      hidden: !maskObject,
      hint: maskObject ? layerName.get(maskObject.layerId) : undefined,
      action: () => {
        const layer = sceneApi.getState().layers.find(({ id }) => id === maskObject?.layerId);
        if (!maskObject || !layer) return;
        zoomToLabel(layer, maskObject.label).catch((error: unknown) =>
          reportError(error, `Couldn't zoom to object ${maskObject.label}`),
        );
        onClose();
      },
      content: () => null,
    },
    ...roiRows,
    {
      id: "mesh",
      label: "Mesh",
      icon: BoxesIcon,
      hidden: !request.mesh,
      content: ({ typed }) =>
        request.mesh ? (
          <div className="px-1.5 pb-2 pt-1.5">
            <FloatRunMenu
              objects={[request.mesh]}
              partners={[]}
              sections={ALL_SECTIONS}
              line={null}
              searchPlaceholder="Run on this mesh…"
              emptyText="Nothing runs on this mesh"
              autoFocus={!!typed}
              initialSearch={typed}
              onDone={() => {}}
            />
          </div>
        ) : null,
    },
    ...(layerRun && cut
      ? [
          {
            id: "layer",
            label: `${layerRunTitle(cut.view.kind)} of ${cut.layerName}`,
            icon: layerRunIcon(cut.view.kind),
            content: ({ typed }: { typed?: string }) => (
              <LayerRunMenu layerId={layerRun.layerId} cut={cut} typed={typed} />
            ),
          } satisfies FloatMenuEntry,
        ]
      : []),
    {
      id: "center",
      label: "Center view here",
      icon: FocusIcon,
      hidden: !request.recenter,
      action: () => {
        request.recenter?.();
        onClose();
      },
      content: () => null,
    },
  ];

  return (
    <FloatMenu
      entries={entries}
      pane={pane}
      onPaneChange={onPaneChange}
      // Typing on the root searches what runs on the layer's cut.
      typeTo={layerRun && cut ? "layer" : undefined}
      // A double-click or right-click: the keyboard is the float's.
      autoFocus
    />
  );
};

/** The object a mask holds at the point, by what was read there. */
const maskObjectIn = (readings: readonly ProbeResult[], layers: readonly LayerState[]) => {
  for (const { layerId, values } of readings) {
    const layer = layers.find(({ id }) => id === layerId);
    const label = values[0]?.value;
    if (!layer || !isLabelLayerState(layer) || label == null || label === labelBackground(layer)) continue;
    return { layerId, label };
  }
  return null;
};

/** A shape's own menu, in a pane of this one, with its own way in and back. */
const NestedShapeMenu = ({ roi, staging, typed }: { roi: VisibleRoi; staging: FloatStaging; typed?: string }) => {
  const [pane, setPane] = useState<string | null>(null);
  const selected = useMemo(() => {
    const { bounds: _bounds, zSpan: _zSpan, toWorld: _toWorld, ...rest } = roi;
    return rest;
  }, [roi]);
  return (
    <AnnotationFloatMenu
      roi={selected}
      staging={staging}
      pane={pane}
      onPaneChange={setPane}
      autoFocus
      nested
      initialEntry={typed ? { typed } : undefined}
    />
  );
};

/** Values: every visible layer's reading at the point, and making it last. */
const ValuesPane = ({ readings, onDone }: { readings: readonly ProbeResult[]; onDone: () => void }) => {
  const viewerStore = useViewerStoreApi();
  const sceneStore = useSceneStoreApi();
  const modeStore = useModeStoreApi();
  const brickStore = useBrickStoreApi();
  const { createPointAnnotation } = useCreateSceneAnnotation();
  const hitLayerId = useHitLayerId();
  const lead = readings.find((reading) => reading.layerId === hitLayerId) ?? readings[0];
  const world = lead?.worldPos ?? null;

  if (readings.length === 0) {
    return <p className="px-3 py-2 text-xs text-muted-foreground">No visible layer reaches this point.</p>;
  }
  return (
    <div className="flex flex-col gap-2 px-3 pb-2.5 pt-1.5 text-[11px]">
      {readings.map((reading) => (
        <ReadingBlock key={reading.layerId} reading={reading} named={readings.length > 1} />
      ))}
      <div className="flex gap-1.5 pt-1">
        <Button
          variant="outline"
          size="sm"
          title="Keep this point in the Inspect tab, to compare with others"
          onClick={() => {
            createProbePinning({ viewerStore, sceneStore, modeStore, brickStore }).pin(lead);
            onDone();
          }}
        >
          Pin probe point
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!world}
          title="Create a point annotation here"
          onClick={() => {
            if (!world) return;
            createPointAnnotation(world, lead.layerId);
            onDone();
          }}
        >
          Mark point
        </Button>
      </div>
    </div>
  );
};

/**
 * Every visible layer's reading at the hit, read now and again while any
 * value is still loading (bricks landing after the click), for a few seconds.
 */
const useMenuReadings = (hit: ProbeResult | null): readonly ProbeResult[] => {
  const sceneStore = useSceneStoreApi();
  const brickStore = useBrickStoreApi();
  const read = useCallback(
    () => (hit ? readInfoLayers(hit, infoReadContext({ sceneStore, brickStore })) : []),
    [hit, sceneStore, brickStore],
  );
  const [readings, setReadings] = useState<readonly ProbeResult[]>(read);
  useEffect(() => {
    const pending = (list: readonly ProbeResult[]) =>
      list.some((reading) => reading.values.some((value) => value.value === null));
    if (!hit || !pending(readings)) return;
    const until = performance.now() + REREAD_FOR_MS;
    const timer = setInterval(() => {
      const next = read();
      setReadings(next);
      if (!pending(next) || performance.now() >= until) clearInterval(timer);
    }, REREAD_MS);
    return () => clearInterval(timer);
    // Started once per hit: the interval itself carries the re-reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hit, read]);
  return readings;
};

/** The layer the probe stops in — whose reading leads. */
const useHitLayerId = (): string | null => {
  const viewerStore = useViewerStoreApi();
  const sceneStore = useSceneStoreApi();
  return useMemo(
    () => effectiveHitLayerId(viewerStore.getState(), sceneStore.getState().layers),
    [viewerStore, sceneStore],
  );
};

/** "x 120 · y 340 · t 3": the lead reading's voxel in its own dataset. */
const usePointCoords = (readings: readonly ProbeResult[]): string | null => {
  const viewerStore = useViewerStoreApi();
  const sceneStore = useSceneStoreApi();
  const hitLayerId = useHitLayerId();
  const lead = readings.find((reading) => reading.layerId === hitLayerId) ?? readings[0];
  return useMemo(() => {
    if (!lead) return null;
    const layer = sceneStore.getState().layers.find((candidate) => candidate.id === lead.layerId);
    if (!layer) return null;
    const coords = probeAxisCoords(layer, lead.voxelIndex, selectionsFor(viewerStore.getState(), layer.id));
    const parts = Object.entries(coords).map(([axis, value]) => `${axis} ${value}`);
    return parts.length > 0 ? parts.join(" · ") : null;
  }, [lead, sceneStore, viewerStore]);
};
