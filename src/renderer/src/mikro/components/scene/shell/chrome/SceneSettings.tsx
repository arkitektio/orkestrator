import * as THREE from "three";
import { useMemo, useState } from "react";
import { Button } from "@/core/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/core/ui/popover";
import { Slider } from "@/core/ui/slider";
import { Switch } from "@/core/ui/switch";
import { Camera, Settings2 } from "lucide-react";
import { MikroCoordinateSystem } from "@/core/linkers";
import { layerDisplayLabel, sceneLayerLabel } from "../../platform/layerui/layerIdentity";
import { resolveProbeStrategy } from "../../platform/probe/probeModes";
import type { ProbeMode } from "../../platform/probe/probeTypes";
import {
  effectiveHitLayerId,
  readableLayerIds,
  probeSystemIdFor,
} from "../../platform/probe/probeTargeting";
import { usePlansFor } from "@/mikro/lib/attributes/AttributeServiceProvider";
import {
  defaultEnabled,
  isHopEnabled,
  normalizeColumns,
  SPARSE_LIMIT_RANGE,
  type AttributeSelection,
} from "@/mikro/lib/attributes/attributeSelection";
import {
  hopMetaOf,
  isSparseHop,
  isTableHop,
  type AttributeHopLike,
  type AttributePlanLike,
  type TableHopLike,
} from "@/mikro/lib/attributes/attributeTypes";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useModeStore } from "../../platform/stores/modeStore";
import { LIGHT_RIG_RANGES } from "../../platform/gpu/shading";
import { VOLUME_POST_RANGES } from "../../platform/gpu/volumePost";
import { ProjectionMode } from "@/mikro/api/graphql";
import { identityOf } from "../../platform/model/objectIdentity";
import { useSceneStore, useSceneStoreApi } from "../../platform/stores/sceneStore";
import { useViewerStore } from "../../platform/stores/viewerStore";
import { useSettings } from "@/core/settings/store/SettingsContext";
import { ToggleGroup, ToggleGroupItem } from "@/core/ui/toggle-group";
import { BarTooltip } from "../../platform/layerui/BarTooltip";
import { spatialAxisTriple } from "@/core/data/scene/coords/transformGraph";
import { VIEW_PLANES, viewPlaneOf, type ViewPlane } from "@/core/data/scene/coords/viewAxes";
import { useSceneViewAxes, useSetSceneViewAxes } from "../../platform/stores/sceneViewAxes";
import { useSceneDisplayRemap, useSetSceneDisplayRemap } from "../../platform/stores/sceneDisplayRemap";
import {
  REMAP_RANGE,
  defaultRemapSlot,
  isAlignedTo,
  isRemapActive,
  isotropicRemap,
  remapViewSlot,
  unremapViewPoint,
  type DisplayRemap,
} from "../../platform/model/displayRemap";
import { computeSceneWorldBox } from "../../platform/camera/sceneFit";
import { placementToSpatialAffine } from "@/core/data/scene/coords/transformGraph";
import { worldViewTriple, type ViewAxes, type WorldSlot } from "@/core/data/scene/coords/viewAxes";
import { isBrickLayer } from "../../platform/model/layerGuards";
import { Alert, AlertDescription } from "@/core/ui/alert";
import { TriangleAlert } from "lucide-react";
import { useMeshDesignStore } from "../../features/meshDesign/store/meshDesignStore";

const SettingRow = ({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) => (
  <div className="flex items-center justify-between gap-4 py-1">
    <span className="text-xs text-muted-foreground">{label}</span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </div>
);

/** The label + mono value chip + slider shape used by every numeric setting
 * in this popover (probe threshold, iso threshold, the light rig). */
const SliderRow = ({
  label,
  value,
  min,
  max,
  step,
  decimals = 2,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  decimals?: number;
  onChange: (v: number) => void;
}) => (
  <div className="mt-2">
    <div className="flex items-center justify-between text-[10px] font-medium text-muted-foreground">
      <span>{label}</span>
      <span className="rounded bg-muted px-1 font-mono">{value.toFixed(decimals)}</span>
    </div>
    <Slider
      min={min}
      max={max}
      step={step}
      value={[value]}
      onValueChange={([next]) => onChange(next)}
      className="py-2"
    />
  </div>
);

/**
 * The CINEMATIC <-> SCIENTIFIC preset, and the light rig it enables.
 *
 * SCIENTIFIC (the default, and what this renderer has always been) means
 * screen value is a documented function of data value: no volume shading, no
 * filmic grading, no reconstruction filter. CINEMATIC adds all three.
 *
 * INVARIANT C1 — everything the preset gates is display-space. It never
 * touches clim, the transfer curve, gamma, the colormap or the projection
 * mode, so a probe reading is identical in both modes. See
 * `../../CINEMATIC_MODE.md`.
 *
 * The toggle stays ENABLED even when no layer would be shaded: `cinematic` is
 * scene-wide while `projection` is per-layer, and "disable it when it would do
 * nothing" needs a scene-to-layer coupling that does not exist and is not
 * worth building. The label carries the truth instead.
 */
const CinematicSection = () => {
  const cinematic = useModeStore((s) => s.cinematic);
  const setCinematic = useModeStore((s) => s.setCinematic);
  const lightRig = useModeStore((s) => s.lightRig);
  const setLightRig = useModeStore((s) => s.setLightRig);
  const resetLightRig = useModeStore((s) => s.resetLightRig);
  const post = useModeStore((s) => s.post);
  const setPost = useModeStore((s) => s.setPost);
  const resetPost = useModeStore((s) => s.resetPost);
  const isoThreshold = useModeStore((s) => s.isoThreshold);
  const setIsoThreshold = useModeStore((s) => s.setIsoThreshold);
  // The iso threshold defines the surface, so it is only meaningful when some
  // visible layer actually extracts one. A SCALAR selector (P9c/P17): only the
  // boolean matters here, and the `layers` array changes identity on every
  // per-tick layer edit.
  const hasIsosurface = useSceneStore((s) =>
    s.layers.some(
      (candidate) =>
        candidate.visible !== false && candidate.projection === ProjectionMode.Isosurface,
    ),
  );

  const interpolateSlices = useModeStore((s) => s.interpolateSlices);
  const setInterpolateSlices = useModeStore((s) => s.setInterpolateSlices);

  return (
    <div className="mt-1 border-t pt-1">
      <SettingRow
        label="Smooth slices"
        checked={interpolateSlices}
        onChange={setInterpolateSlices}
      />
      <p className="text-[10px] leading-4 text-muted-foreground">
        {interpolateSlices
          ? "2D slices blend between voxels. Probes still read the raw values."
          : "2D slices show each voxel as a block."}
      </p>
      <SettingRow label="Cinematic" checked={cinematic} onChange={setCinematic} />
      <p className="text-[10px] leading-4 text-muted-foreground">
        {cinematic
          ? "Lights every projection, with filmic grading. On MIP, brightness no longer reads as intensity."
          : "Faithful: unlit, no grading. Values map straight to screen."}
      </p>

      {hasIsosurface && (
        <SliderRow
          label="Iso threshold"
          value={isoThreshold}
          min={0}
          max={1}
          step={0.005}
          decimals={3}
          onChange={setIsoThreshold}
        />
      )}

      {cinematic && (
        <div className="mt-2 border-t pt-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium text-muted-foreground">
              Light rig
            </span>
            <button
              onClick={resetLightRig}
              className="rounded px-1 text-[10px] text-muted-foreground hover:text-foreground"
              title="Restore the default key + fill rig"
            >
              Reset
            </button>
          </div>
          <SliderRow
            label="Ambient"
            value={lightRig.ambient}
            {...LIGHT_RIG_RANGES.ambient}
            onChange={(ambient) => setLightRig({ ambient })}
          />
          <SliderRow
            label="Specular"
            value={lightRig.specular}
            {...LIGHT_RIG_RANGES.specular}
            onChange={(specular) => setLightRig({ specular })}
          />
          <SliderRow
            label="Shininess"
            value={lightRig.shininess}
            {...LIGHT_RIG_RANGES.shininess}
            decimals={0}
            onChange={(shininess) => setLightRig({ shininess })}
          />
          <SliderRow
            label="Surface gain"
            value={lightRig.surfaceGain}
            {...LIGHT_RIG_RANGES.surfaceGain}
            decimals={1}
            onChange={(surfaceGain) => setLightRig({ surfaceGain })}
          />
          {/* The MIP tradeoff, as a dial rather than a hardcoded choice. At 0 a
              max projection keeps its quantitative reading and gains only
              highlights; at 1 it is shaded exactly like a VOLUME layer and sits
              naturally beside one. Tune it against real data. */}
          <SliderRow
            label="MIP shading"
            value={lightRig.mipShading}
            {...LIGHT_RIG_RANGES.mipShading}
            onChange={(mipShading) => setLightRig({ mipShading })}
          />
          <p className="text-[10px] leading-4 text-muted-foreground">
            0 keeps MIP brightness equal to max intensity; 1 shades it like a volume.
          </p>

          {/* Post-processing. Applied to the VOLUME TARGET only, so it never
              touches the grid, axis, ROI outlines, track lines or handles —
              see platform/gpu/volumePost.ts. 3D only. It used to ride the
              `orkestrator.volumeTarget` kill switch (no target, no post); the
              compositor is now unconditional — OCTREE_RENDERER.md §6.9. */}
          <div className="mt-2 border-t pt-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-medium text-muted-foreground">
                Glow &amp; grading
              </span>
              <button
                onClick={resetPost}
                className="rounded px-1 text-[10px] text-muted-foreground hover:text-foreground"
                title="Restore the default glow and grading"
              >
                Reset
              </button>
            </div>
            <SliderRow
              label="Bloom"
              value={post.bloomStrength}
              {...VOLUME_POST_RANGES.bloomStrength}
              onChange={(bloomStrength) => setPost({ bloomStrength })}
            />
            <SliderRow
              label="Bloom radius"
              value={post.bloomRadius}
              {...VOLUME_POST_RANGES.bloomRadius}
              onChange={(bloomRadius) => setPost({ bloomRadius })}
            />
            <SliderRow
              label="Bloom threshold"
              value={post.bloomThreshold}
              {...VOLUME_POST_RANGES.bloomThreshold}
              onChange={(bloomThreshold) => setPost({ bloomThreshold })}
            />
            <SliderRow
              label="Saturation"
              value={post.saturation}
              {...VOLUME_POST_RANGES.saturation}
              onChange={(saturation) => setPost({ saturation })}
            />
            <SliderRow
              label="Vibrance"
              value={post.vibrance}
              {...VOLUME_POST_RANGES.vibrance}
              onChange={(vibrance) => setPost({ vibrance })}
            />
            <SliderRow
              label="Vignette"
              value={post.vignette}
              {...VOLUME_POST_RANGES.vignette}
              onChange={(vignette) => setPost({ vignette })}
            />
            <p className="text-[10px] leading-4 text-muted-foreground">
              3D only. Vignette dims real data at the frame edge.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

const PROBE_MODES: { mode: ProbeMode; label: string }[] = [
  { mode: "auto", label: "Auto" },
  { mode: "first-hit", label: "First hit" },
  { mode: "max", label: "Max" },
  { mode: "gradient", label: "Gradient" },
];

const STRATEGY_LABELS: Record<string, string> = {
  "first-hit": "first hit",
  max: "max intensity",
  gradient: "strongest gradient",
  "volume-accum": "opacity depth",
  plane: "plane",
};

/** How deep a hop sits in its plan's chain — the landing is 0. */
const hopDepth = (plan: AttributePlanLike, hop: AttributeHopLike): number => {
  let depth = 0;
  let current: AttributeHopLike | undefined = hop;
  while (current && current.parent !== null && current.parent !== undefined) {
    const parentIndex: number = current.parent;
    current = plan.hops.find((candidate) => candidate.index === parentIndex);
    depth += 1;
  }
  return depth;
};

/** The column checklist under an expanded TABLE hop. `null` = every column. */
const ColumnChecklist = ({
  hop,
  columns,
  onChange,
}: {
  hop: TableHopLike;
  columns: readonly string[] | null;
  onChange: (columns: readonly string[] | null) => void;
}) => {
  const names = hop.lookup.attributes.map((attribute) => attribute.name);
  const kept = new Set(columns ?? names);
  const toggle = (name: string) => {
    const next = names.filter((candidate) => (candidate === name ? !kept.has(name) : kept.has(candidate)));
    // Everything unticked is not "nothing": the last column stays selected.
    if (next.length === 0) return;
    onChange(normalizeColumns(hop, next));
  };
  return (
    <div className="ml-4 mt-0.5 space-y-0.5 border-l border-border/60 pl-2">
      {hop.lookup.attributes.map((attribute) => (
        <label
          key={attribute.name}
          className="flex cursor-pointer items-center gap-1.5 text-[10px] text-muted-foreground"
        >
          <input
            type="checkbox"
            className="h-3 w-3 accent-primary"
            checked={kept.has(attribute.name)}
            onChange={() => toggle(attribute.name)}
          />
          <span className="truncate">{attribute.longName ?? attribute.name}</span>
        </label>
      ))}
      {columns !== null && (
        <button
          className="text-[10px] text-primary/80 hover:text-primary"
          onClick={() => onChange(null)}
        >
          select all
        </button>
      )}
    </div>
  );
};

const HopRow = ({
  plan,
  hop,
  selection,
}: {
  plan: AttributePlanLike;
  hop: AttributeHopLike;
  selection: AttributeSelection;
}) => {
  const setHopEnabled = useViewerStore((s) => s.setHopEnabled);
  const setHopColumns = useViewerStore((s) => s.setHopColumns);
  const [open, setOpen] = useState(false);
  const meta = hopMetaOf(plan, hop);
  const parent =
    hop.parent === null || hop.parent === undefined
      ? null
      : plan.hops.find((candidate) => candidate.index === hop.parent) ?? null;
  const parentEnabled = parent === null || isHopEnabled(selection, plan, parent);
  const chosen = selection.hops[meta.hopKey]?.enabled ?? defaultEnabled(plan, hop);
  const columns = selection.hops[meta.hopKey]?.columns ?? null;
  const expandable = isTableHop(hop) && hop.lookup.attributes.length > 0;
  const narrowed = columns !== null && isTableHop(hop);

  return (
    <div style={{ paddingLeft: hopDepth(plan, hop) * 10 }}>
      <div className="flex items-center justify-between gap-2 py-0.5">
        <span className="flex min-w-0 items-center gap-1">
          {expandable ? (
            <button
              className="text-muted-foreground hover:text-foreground"
              onClick={() => setOpen((value) => !value)}
              title={open ? "Hide columns" : "Choose columns"}
            >
              {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </button>
          ) : (
            <span className="inline-block w-3" />
          )}
          <span className="truncate text-xs text-muted-foreground" title={meta.name}>
            {meta.name}
          </span>
          <span
            className={`rounded px-1 text-[9px] font-medium ${
              meta.kind === "SPARSE"
                ? "bg-chart-2/15 text-chart-2"
                : meta.kind === "ARRAY"
                  ? "bg-chart-4/15 text-chart-4"
                  : "bg-muted text-muted-foreground"
            }`}
          >
            {meta.kind === "SPARSE" ? "matrix" : meta.kind === "ARRAY" ? "array" : "table"}
          </span>
          {meta.via && <span className="truncate text-[9px] text-muted-foreground/70">{meta.via}</span>}
          {narrowed && (
            <span className="text-[9px] text-muted-foreground/70">
              {columns.length}/{(hop as TableHopLike).lookup.attributes.length}
            </span>
          )}
        </span>
        <Switch
          checked={chosen && parentEnabled}
          disabled={!parentEnabled}
          onCheckedChange={(value) => setHopEnabled(meta.hopKey, value)}
          title={
            !parentEnabled
              ? "Switch on what this hop binds from first"
              : meta.kind === "SPARSE"
                ? "One object's whole profile — off by default"
                : meta.kind === "ARRAY"
                  ? "One object's line through the array, read once per object"
                  : undefined
          }
        />
      </div>
      {open && isTableHop(hop) && (
        <ColumnChecklist
          hop={hop}
          columns={columns}
          onChange={(next) => setHopColumns(meta.hopKey, next)}
        />
      )}
    </div>
  );
};

/** The plans of one system, one row per hop of each chain. */
const AttributeFetchGroup = ({ systemId, title }: { systemId: string; title: string }) => {
  const plans = usePlansFor(systemId);
  const selection = useViewerStore((s) => s.attributeSelection);
  if (plans === null) {
    return <p className="text-[10px] text-muted-foreground">{title}: discovering attributes…</p>;
  }
  if (plans.length === 0) {
    return <p className="text-[10px] text-muted-foreground">{title}: no attributes attached</p>;
  }
  return (
    <div>
      <div className="text-[10px] font-medium text-muted-foreground">{title}</div>
      {plans.map((plan) =>
        plan.hops.map((hop) => (
          <HopRow key={`${plan.edge.id}:${hop.index}`} plan={plan} hop={hop} selection={selection} />
        )),
      )}
    </div>
  );
};

/**
 * What a hover FETCHES. Lists every attribute plan of each visible layer (the
 * readout's layers, `readableLayerIds`) and of each mesh/network
 * collection in the scene, which a pick
 * probes), one row per hop of each chain: the landing table or matrix, then
 * the references it can cross. Each hop has a switch; a table hop unfolds to
 * a column checklist; matrices share one cap on how much of a profile is
 * kept. Choices persist per browser, keyed by the hop — the same data in
 * another scene remembers them.
 */
const AttributeFetchSection = ({ readLayers }: { readLayers: readonly LayerStateLike[] }) => {
  const sceneStoreApi = useSceneStoreApi();
  const collectionsKey = useSceneStore((s) =>
    s.sceneLayers
      .map((layer) =>
        (layer.__typename === "MeshLayer" || layer.__typename === "NetworkLayer") &&
        layer.collection?.coordinateSystem?.id
          ? `${layer.id}:${layer.collection.coordinateSystem.id}:${layer.name ?? ""}`
          : "",
      )
      .filter(Boolean)
      .join("|"),
  );
  const groups = useMemo(() => {
    const out: { systemId: string; title: string }[] = [];
    const seen = new Set<string>();
    for (const layer of readLayers) {
      const systemId = probeSystemIdFor(layer);
      if (!systemId || seen.has(systemId)) continue;
      seen.add(systemId);
      out.push({ systemId, title: layerDisplayLabel(layer) });
    }
    for (const layer of sceneStoreApi.getState().sceneLayers) {
      if (layer.__typename !== "MeshLayer" && layer.__typename !== "NetworkLayer") continue;
      const systemId = layer.collection?.coordinateSystem?.id;
      if (!systemId || seen.has(systemId)) continue;
      seen.add(systemId);
      out.push({ systemId, title: layer.name ?? layer.__typename });
    }
    return out;
    // The key STANDS FOR the scene layers read via getState().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionsKey, readLayers, sceneStoreApi]);
  const selection = useViewerStore((s) => s.attributeSelection);
  const setSparseLimit = useViewerStore((s) => s.setSparseLimit);
  const plansOfFirst = usePlansFor(groups[0]?.systemId ?? null);
  const anySparse = (plansOfFirst ?? []).some((plan) => plan.hops.some(isSparseHop));

  if (groups.length === 0) return null;
  return (
    <div className="mt-2">
      <div className="text-[10px] font-medium text-muted-foreground">Attributes on hover</div>
      <div className="mt-1 space-y-1">
        {groups.map((group) => (
          <AttributeFetchGroup key={group.systemId} systemId={group.systemId} title={group.title} />
        ))}
      </div>
      {anySparse && (
        <SliderRow
          label="Matrix entries kept"
          value={selection.sparseLimit}
          min={SPARSE_LIMIT_RANGE.min}
          max={SPARSE_LIMIT_RANGE.max}
          step={SPARSE_LIMIT_RANGE.step}
          decimals={0}
          onChange={setSparseLimit}
        />
      )}
    </div>
  );
};

type LayerStateLike = Parameters<typeof layerDisplayLabel>[0] & Parameters<typeof probeSystemIdFor>[0];

/**
 * How the probe BEHAVES — march strategy, threshold, what a hover fetches.
 * Moved out of the probe HUD so the readout can be just the reading; these are
 * settings, and this popover is where the scene's settings live. WHICH layers
 * the probe involves is a button of its own in the control bar
 * (`LayerTargetPicker`).
 */
const ProbeSettingsSection = () => {
  const displayMode = useModeStore((s) => s.displayMode);
  const probeMode = useViewerStore((s) => s.probeMode);
  const setProbeMode = useViewerStore((s) => s.setProbeMode);
  const probeThreshold = useViewerStore((s) => s.probeThreshold);
  const setProbeThreshold = useViewerStore((s) => s.setProbeThreshold);
  const dataLayerId = useViewerStore((s) => s.dataLayerId);
  const probeLayerId = useViewerStore((s) => s.probeLayerId);
  const pickLayerId = useViewerStore((s) => s.pickLayerId);
  const sceneStoreApi = useSceneStoreApi();
  // A SCALAR key over exactly what this section reads per layer (P9c/P17):
  // identity + display-label inputs for the fetch section, visibility, and the
  // projection the strategy resolves against. `layersPlanKey` won't do here —
  // it deliberately ignores `projection` and `name` — and subscribing to the
  // array re-rendered this popover on every per-tick layer edit.
  const layersKey = useSceneStore((s) =>
    s.layers
      .map(
        (l) =>
          `${l.id}:${l.visible === false ? 0 : 1}:${l.projection ?? ""}:${
            l.lens.name ?? ""
          }:${l.__typename}:${identityOf(l.lens)}:${l.phasors.length}:${l.channels.length}`,
      )
      .join("|"),
  );

  // The strategy resolves against the layer the next ray will STOP in — the
  // effective hit target — since this section configures future probes, not a
  // reading that already happened. The fetch section lists every visible
  // layer's plans: those are what a hover reads.
  const { targetLayer, readLayers } = useMemo(() => {
    const { layers } = sceneStoreApi.getState();
    const targetId = effectiveHitLayerId({ dataLayerId, probeLayerId, pickLayerId }, layers);
    const readIds = readableLayerIds(layers);
    return {
      targetLayer: layers.find((candidate) => candidate.id === targetId),
      readLayers: layers.filter((candidate) => readIds.includes(candidate.id)),
    };
    // The key STANDS FOR the layers array read via getState().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layersKey, dataLayerId, probeLayerId, pickLayerId, sceneStoreApi]);
  const resolved = resolveProbeStrategy(
    probeMode,
    targetLayer?.projection,
    probeThreshold,
  );
  // The slider matters only where the march actually consumes it: 3D, an
  // effective first-hit strategy, and not the iso override.
  const showThreshold =
    displayMode === "3D" &&
    resolved.strategy === "first-hit" &&
    resolved.threshold === probeThreshold;

  return (
    <div className="mt-1 border-t pt-1">
      <div className="py-1 text-xs font-medium">Probe</div>

      {displayMode === "3D" && (
        <div className="mt-2">
          <div className="grid grid-cols-4 gap-0.5 rounded bg-muted p-0.5">
            {PROBE_MODES.map(({ mode, label }) => (
              <button
                key={mode}
                onClick={() => setProbeMode(mode)}
                className={`rounded px-1 py-0.5 text-[10px] transition-colors ${
                  probeMode === mode
                    ? "bg-background font-medium shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {probeMode === "auto" && (
            <p className="mt-1 text-[10px] leading-4 text-muted-foreground">
              Following the projection: {STRATEGY_LABELS[resolved.strategy]}.
            </p>
          )}
        </div>
      )}

      {showThreshold && (
        <div className="mt-2">
          <div className="flex items-center justify-between text-[10px] font-medium text-muted-foreground">
            <span>Threshold</span>
            <span className="rounded bg-muted px-1 font-mono">
              {probeThreshold.toFixed(3)}
            </span>
          </div>
          <Slider
            min={0}
            max={1}
            step={0.005}
            value={[probeThreshold]}
            onValueChange={([value]) => setProbeThreshold(value)}
            className="py-2"
          />
        </div>
      )}

      <AttributeFetchSection readLayers={readLayers} />
    </div>
  );
};

/**
 * Everything you can change about how the scene is DRAWN, behind one gear.
 *
 * This used to be a card floating in the foldable left column, which put view
 * settings in a different corner from the mode controls that they read as part
 * of. It is now a bare button — no card, no positioning of its own — so it
 * composes into the bottom-right HUD row in `SceneModeControls`, next to the
 * display toggle. The screenshot moved inside the popover for the same reason:
 * one button in the HUD rather than two.
 */
/**
 * Which plane of the world the screen shows: the world's own x/y (XY), or
 * one of the two side planes. Only the screen axes move — every layer stays
 * where its registration puts it, and its lens axes are read off that
 * placement again (`viewAxes.ts`). Session-only; changing it rebuilds the
 * scene's stores, so the bricks re-plan as slabs of the new plane.
 */
const PlaneSection = () => {
  const sceneId = useSceneStore((s) => s.id);
  const world = useSceneStore((s) => s.transformContext.worldCoordinateSystem);
  const view = useSceneViewAxes(sceneId);
  const setView = useSetSceneViewAxes();
  const triple = spatialAxisTriple(world);
  // A plane world has no side to look from.
  if (!triple[2]) return null;
  const label = (plane: ViewPlane) => {
    const [x, y] = VIEW_PLANES[plane];
    return `${triple[x]}${triple[y]}`.toUpperCase();
  };
  return (
    <div className="mb-1 flex items-center justify-between gap-2 pb-1">
      <span className="text-xs text-muted-foreground">Plane</span>
      <ToggleGroup
        type="single"
        size="sm"
        variant="outline"
        value={viewPlaneOf(view) ?? "XY"}
        onValueChange={(plane) => plane && setView(sceneId, VIEW_PLANES[plane as ViewPlane])}
      >
        {(Object.keys(VIEW_PLANES) as ViewPlane[]).map((plane) => (
          <ToggleGroupItem
            key={plane}
            value={plane}
            className="h-6 px-2 font-mono text-[10px]"
            title={`Look at the world's ${label(plane)} plane, down ${triple[VIEW_PLANES[plane][2]]}`}
          >
            {label(plane)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
};


/** Slider position (log10 of the factor) ↔ factor. */
const toFactor = (position: number) => 10 ** position;
const toPosition = (factor: number) => Math.log10(factor);
/** Snap to exactly 1× near the middle, so "physical" is easy to hit. */
const snapUnit = (factor: number) => (Math.abs(Math.log10(factor)) < 0.02 ? 1 : factor);

/**
 * The display REMAP: one world axis drawn stretched or squashed for every
 * layer, so a very anisotropic sample can be read (`displayRemap.ts`,
 * COORDINATE_SYSTEMS.md §1 R1b). Session-only, display-only; while it is on,
 * new annotations are stored physically and every other save of a position is
 * refused, and the warning says so.
 */
const RemapSection = () => {
  const sceneId = useSceneStore((s) => s.id);
  const transformContext = useSceneStore((s) => s.transformContext);
  const api = useSceneStoreApi();
  const view = useSceneViewAxes(sceneId);
  const remap = useSceneDisplayRemap(sceneId);
  const setRemap = useSetSceneDisplayRemap();
  const triple = spatialAxisTriple(transformContext.worldCoordinateSystem);
  const available = ([0, 1, 2] as WorldSlot[]).filter((slot) => triple[slot]);
  const active = isRemapActive(remap);
  // A design session's meshes live in raw three-space, not behind a layer
  // placement, so the remap would leave them behind: no remap while one holds
  // meshes (and no DESIGN while remapped, `modeCompat.ts`).
  const designing = useMeshDesignStore((state) => state.meshes.length > 0);

  const slot: WorldSlot = useMemo(() => {
    if (remap) return remap.slot;
    const { layers } = api.getState();
    return defaultRemapSlot(
      layers.filter((layer) => layer.zAxis).map((layer) => layer.affineMatrix),
      view,
      available,
      available.at(-1) ?? 2,
    );
    // The default is read once per scene/view, not on every layer edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remap, api, view, available.join(",")]);

  // Layers the stretch shears: rotated relative to the world. A SCALAR-ish
  // selector over the placements only, recomputed while the remap is on.
  const sheared = useSceneStore((state) => {
    if (!active) return "";
    const worldSpatial = worldViewTriple(state.transformContext);
    const viewSlot = remapViewSlot({ slot, factor: 1, pivot: 0 }, view);
    return state.sceneLayers
      .filter((layer) => layer.asAffine)
      .filter((layer) => {
        const dataSpatial = isBrickLayer(layer)
          ? [layer.renderAxes.x, layer.renderAxes.y, layer.renderAxes.z]
          : worldSpatial;
        const spatial = placementToSpatialAffine(layer.asAffine, dataSpatial, worldSpatial);
        return !isAlignedTo(spatial, viewSlot);
      })
      // Called by the metadata beneath it, like every layer (`layerDisplayLabel`).
      .map((layer) => sceneLayerLabel(layer))
      .join("\u0000");
  });
  const shearedNames = sheared ? sheared.split("\u0000") : [];

  const axisName = (candidate: WorldSlot) => (triple[candidate] ?? "?").toUpperCase();

  /** The world coordinate along `nextSlot` at the scene's (physical) centre. */
  const physicalCentre = (nextSlot: WorldSlot): number => {
    const box = computeSceneWorldBox(api.getState().layers);
    if (!box) return 0;
    const centre = box.getCenter(new THREE.Vector3());
    const physical = unremapViewPoint([centre.x, centre.y, centre.z], remap, view);
    return physical[remapViewSlot({ slot: nextSlot, factor: 1, pivot: 0 }, view)];
  };

  const write = (next: DisplayRemap) =>
    setRemap(sceneId, isRemapActive(next) ? next : null);

  const onFactor = (factor: number) => {
    const snapped = snapUnit(factor);
    // The pivot is fixed when leaving 1×, at the scene's centre, so the data
    // stays in view while dragging and does not creep as layers arrive.
    const pivot = active ? remap.pivot : physicalCentre(slot);
    write({ slot, factor: snapped, pivot });
  };

  const onSlot = (next: WorldSlot) => {
    if (!active) {
      // Nothing drawn yet: remember the choice at 1× by stating it inactive.
      setRemap(sceneId, { slot: next, factor: 1, pivot: 0 });
      return;
    }
    write({ slot: next, factor: remap.factor, pivot: physicalCentre(next) });
  };

  const factor = remap?.factor ?? 1;

  // What "Force isotropy" would set, as a scalar key so the selector stays
  // stable across layer edits that do not move a lattice.
  const isotropicKey = useSceneStore((state) => {
    const target = isotropicRemap(
      state.layers.filter((layer) => layer.zAxis).map((layer) => layer.affineMatrix),
      state.transformContext.viewAxes as ViewAxes | null,
      state.displayRemap,
      available,
    );
    return target ? `${target.slot}:${target.factor}` : "";
  });
  const isotropic = isotropicKey
    ? { slot: Number(isotropicKey.split(":")[0]) as WorldSlot, factor: Number(isotropicKey.split(":")[1]) }
    : null;
  const alreadyIsotropic =
    !!isotropic && active && remap.slot === isotropic.slot && Math.abs(remap.factor - isotropic.factor) < 1e-3;

  /** Draw the voxels cubic: the odd axis scaled to the others' voxel size. */
  const onForceIsotropy = () => {
    if (!isotropic) return;
    const pivot = active && remap.slot === isotropic.slot ? remap.pivot : physicalCentre(isotropic.slot);
    write({ slot: isotropic.slot, factor: isotropic.factor, pivot });
  };

  // After every hook: a world without space axes has nothing to remap.
  if (!available.length) return null;

  return (
    <div className="mb-1 border-b pb-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">Remap axis</span>
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          value={String(slot)}
          disabled={designing}
          onValueChange={(value) => value && onSlot(Number(value) as WorldSlot)}
        >
          {available.map((candidate) => (
            <ToggleGroupItem
              key={candidate}
              value={String(candidate)}
              className="h-6 px-2 font-mono text-[10px]"
              title={`Stretch or squash the world's ${axisName(candidate)} axis`}
            >
              {axisName(candidate)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="mt-1">
        <div className="flex items-center justify-between text-[10px] font-medium text-muted-foreground">
          <span>{axisName(slot)} scale</span>
          <span className="flex items-center gap-1">
            <span className="rounded bg-muted px-1 font-mono">{factor.toFixed(2)}×</span>
            {active && (
              <button
                onClick={() => setRemap(sceneId, { slot, factor: 1, pivot: 0 })}
                className="rounded px-1 text-[10px] text-muted-foreground hover:text-foreground"
                title="Back to physical proportions"
              >
                Reset
              </button>
            )}
          </span>
        </div>
        <Slider
          min={toPosition(REMAP_RANGE.min)}
          max={toPosition(REMAP_RANGE.max)}
          step={0.01}
          value={[toPosition(factor)]}
          onValueChange={([position]) => onFactor(toFactor(position))}
          disabled={designing}
          className="py-2"
        />
        {designing && (
          <p className="text-[10px] leading-4 text-muted-foreground">
            Commit or discard the mesh design first: its meshes would not follow the remap.
          </p>
        )}
        <Button
          variant="outline"
          size="xs"
          className="mt-1 h-6 w-full text-[10px]"
          disabled={designing || !isotropic || alreadyIsotropic}
          onClick={onForceIsotropy}
          title={
            !isotropic
              ? "The voxels are already (close to) cubic, or no layer has depth."
              : alreadyIsotropic
                ? "The voxels are already drawn cubic."
                : `Draw the voxels cubic: ${axisName(isotropic.slot)} ×${isotropic.factor.toFixed(2)}`
          }
        >
          Force isotropy
          {isotropic && !alreadyIsotropic && (
            <span className="ml-1 font-mono text-muted-foreground">
              {axisName(isotropic.slot)} ×{isotropic.factor.toFixed(2)}
            </span>
          )}
        </Button>
      </div>
      {active && (
        <Alert className="mt-1">
          <TriangleAlert className="text-warning" />
          <AlertDescription className="text-[10px] leading-4">
            Display only: lengths along {axisName(slot)} are drawn {factor.toFixed(2)}× and are
            not physical, so the scale bar and grid hide while they would measure it (draw
            readouts and the Z readout show physical values). New annotations are stored at
            their true position; tours, scene tiles, mesh design and registration saves are off
            until 1×.
            {shearedNames.length > 0 && (
              <>
                {" "}
                {shearedNames.length === 1 ? "One layer is" : `${shearedNames.length} layers are`}{" "}
                rotated relative to the world and will look sheared: {shearedNames.join(", ")}.
              </>
            )}
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
};

const SCROLL_GESTURES = [
  {
    value: "auto",
    label: "Auto",
    hint: "Guess per gesture: a trackpad swipe pans (orbits in 3D), a mouse wheel zooms",
  },
  { value: "zoom", label: "Zoom", hint: "Scrolling zooms — for a mouse wheel" },
  {
    value: "pan",
    label: "Pan",
    hint: "Scrolling pans (orbits in 3D) — for a trackpad; pinch to zoom",
  },
] as const;

export const SceneSettings = () => {
  const displayMode = useModeStore((s) => s.displayMode);
  const zoomToCursor = useModeStore((s) => s.zoomToCursor);
  const pivotOnProbe = useModeStore((s) => s.pivotOnProbe);
  const smoothOrbit = useModeStore((s) => s.smoothOrbit);
  const setZoomToCursor = useModeStore((s) => s.setZoomToCursor);
  const setPivotOnProbe = useModeStore((s) => s.setPivotOnProbe);
  const setSmoothOrbit = useModeStore((s) => s.setSmoothOrbit);
  const isDebug = useViewerStore((state) => state.debug);
  const world = useSceneStore(
    (state) => state.transformContext.worldCoordinateSystem,
  );
  const showScaleBar = useViewerStore((state) => state.showScaleBar);
  const showChannelLegend = useViewerStore((state) => state.showChannelLegend);
  const setShowChannelLegend = useViewerStore((state) => state.setShowChannelLegend);
  const showScaleGrid = useViewerStore((state) => state.showScaleGrid);
  const showSceneAxis = useViewerStore((state) => state.showSceneAxis);
  const showLodReadout = useViewerStore((state) => state.showLodReadout);

  const setDebug = useViewerStore((state) => state.setDebug);
  const setShowScaleBar = useViewerStore((state) => state.setShowScaleBar);
  const setShowScaleGrid = useViewerStore((state) => state.setShowScaleGrid);
  const setShowSceneAxis = useViewerStore((state) => state.setShowSceneAxis);
  const setShowLodReadout = useViewerStore((state) => state.setShowLodReadout);

  const captureScreenshot = useViewerStore((state) => state.captureScreenshot);
  const { settings, setSettings } = useSettings();

  // Capture the current 3D scene (layers + in-scene axis/grid, not HTML overlays
  // or the gizmo) and save it as a PNG via the standard <a download> pattern.
  const onScreenshot = async () => {
    if (!captureScreenshot) return;
    const blob = await captureScreenshot();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${world?.name ?? "scene"}-screenshot.png`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Popover>
      <BarTooltip label="View settings">
        <PopoverTrigger asChild>
          <Button
            variant={isDebug ? "destructive" : "outline"}
            size={"xs"}
            className={isDebug ? "h-7 w-8 p-0" : "h-7 w-8 bg-background p-0"}
          >
            <Settings2 className="h-3.5 w-3.5" />
          </Button>
        </PopoverTrigger>
      </BarTooltip>
      {/* Focus going back to the trigger would reopen the tooltip on close. */}
      <PopoverContent
        align="end"
        className="w-56"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <PlaneSection />
        <RemapSection />

        {/* An action, not a setting — but it belongs to the same question
            ("what does this view look like?"), and it is one click too rare to
            spend a permanent slot in the HUD on. */}
        <Button
          variant={"outline"}
          size={"xs"}
          className="mb-1 h-7 w-full justify-start gap-2"
          onClick={onScreenshot}
          disabled={!captureScreenshot}
          title="Save a PNG screenshot of the current view"
        >
          <Camera className="h-3.5 w-3.5" />
          <span className="text-xs">Save screenshot</span>
        </Button>

        <div className="border-t pt-1">
          <SettingRow
            label="Scale bar"
            checked={showScaleBar}
            onChange={setShowScaleBar}
          />
          <SettingRow
            label="Legend"
            checked={showChannelLegend}
            onChange={setShowChannelLegend}
          />
          <SettingRow
            label="Grid"
            checked={showScaleGrid}
            onChange={setShowScaleGrid}
          />
          <SettingRow
            label="Origin axis"
            checked={showSceneAxis}
            onChange={setShowSceneAxis}
          />
          <SettingRow
            label="LOD readout"
            checked={showLodReadout}
            onChange={setShowLodReadout}
          />
          <SettingRow label="Debug" checked={isDebug} onChange={setDebug} />
          {/* An app preference, not a per-scene one — it persists with the
              other settings. It sits here because it answers the same question
              as the button above it: who records what this view looks like. */}
          <SettingRow
            label="Auto thumbnail"
            checked={settings.autoSceneSnapshot}
            onChange={(autoSceneSnapshot) =>
              setSettings({ ...settings, autoSceneSnapshot })
            }
          />
        </div>

        {/* Camera behaviour. The pivot/zoom pair used to be exclusive camera
            modes; as switches they compose, so you can orbit around the probe
            *and* zoom to the cursor. Rotation is 2D-disabled, so those two are
            3D-only — but smoothing damps panning and dollying as well, so it
            is offered in both modes. */}
        <div className="mt-1 border-t pt-1">
          <SettingRow
            label="Smooth camera"
            checked={smoothOrbit}
            onChange={setSmoothOrbit}
          />
          {/* What a plain scroll does — an app preference (it belongs to the
              mouse or trackpad, not the scene). A pinch always zooms. */}
          <div className="flex items-center justify-between gap-4 py-1">
            <span className="text-xs text-muted-foreground">Scroll</span>
            <ToggleGroup
              type="single"
              size="sm"
              variant="outline"
              value={settings.sceneScrollGesture}
              onValueChange={(value) =>
                value &&
                setSettings({
                  ...settings,
                  sceneScrollGesture: value as typeof settings.sceneScrollGesture,
                })
              }
            >
              {SCROLL_GESTURES.map(({ value, label, hint }) => (
                <ToggleGroupItem
                  key={value}
                  value={value}
                  className="h-6 px-2 text-[10px]"
                  title={hint}
                >
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          {displayMode === "3D" && (
            <>
              <SettingRow
                label="Zoom to cursor"
                checked={zoomToCursor}
                onChange={setZoomToCursor}
              />
              <SettingRow
                label="Orbit around probe"
                checked={pivotOnProbe}
                onChange={setPivotOnProbe}
              />
            </>
          )}
        </div>

        {/* An app preference: how the A hold behaves mid-shape. */}
        <div className="mt-1 border-t pt-1">
          <SettingRow
            label="Keep annotating while drawing"
            checked={settings.keepAnnotatingWhileDrawing}
            onChange={(keepAnnotatingWhileDrawing) =>
              setSettings({ ...settings, keepAnnotatingWhileDrawing })
            }
          />
        </div>

        <CinematicSection />

        <ProbeSettingsSection />

        {world && (
          <div className="mt-1 flex items-center justify-between gap-2 border-t pt-2">
            <span className="text-xs text-muted-foreground">World</span>
            <MikroCoordinateSystem.DetailLink
              object={{ id: world.id }}
              title="The scene's world coordinate system — the space every layer is registered into"
              className="truncate font-mono text-xs"
            >
              {world.name ?? world.id}
            </MikroCoordinateSystem.DetailLink>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};
