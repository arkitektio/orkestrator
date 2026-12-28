import type * as THREE from "three";

import type { QualityTier } from "../quality/qualityGovernor";
import type { PassSets } from "../visibility/passVisibility";

/**
 * Pure core of the volume compositor (R2 reduced-resolution volume target +
 * R1 cached volume compositing) — every decision the impure shell
 * (`features/volume/VolumeCompositor.tsx`) makes per frame lives here so it can be
 * vitest-covered; the shell only executes renders. See OCTREE_RENDERER.md §7.
 */

// ---------------------------------------------------------------------------
// Volume-inputs tracker (registered in viewerStore, NON-reactive)
// ---------------------------------------------------------------------------

/** Mutable bump counter for volume-image-changing edges that no store
 * counter covers (uniform writes). Components bump it alongside their
 * existing `invalidate()`; the compositor reads it imperatively per frame. */
export type VolumeInputsTracker = {
  /** The IMAGE volumes' counter and the reason it last moved. */
  version: number;
  lastReason: string;
  /** The same for the label masks, which are cached in a target of their own. */
  labelVersion: number;
  lastLabelReason: string;
  /** The label changes that move a mask's SURFACE, not just its colours: the
   * images end at opaque masks, so these reach them too (`masksOcclude`). */
  labelDepthVersion: number;
  /** Something both are drawn through: camera uniforms, crop box, occluders. */
  bump: (reason: string) => void;
  /** Only the images (a contrast drag must not re-march the masks). */
  bumpImage: (reason: string) => void;
  /** Only the masks (a mask's colouring must not re-march the images). */
  bumpLabel: (reason: string) => void;
  /** Only the masks, but which pixels they cover, or how opaquely, changed. */
  bumpLabelDepth: (reason: string) => void;
};

export const createVolumeInputsTracker = (): VolumeInputsTracker => {
  const tracker: VolumeInputsTracker = {
    version: 0,
    lastReason: "init",
    labelVersion: 0,
    lastLabelReason: "init",
    labelDepthVersion: 0,
    bump: (reason: string) => {
      tracker.bumpImage(reason);
      tracker.bumpLabelDepth(reason);
    },
    bumpImage: (reason: string) => {
      tracker.version += 1;
      tracker.lastReason = reason;
    },
    bumpLabel: (reason: string) => {
      tracker.labelVersion += 1;
      tracker.lastLabelReason = reason;
    },
    bumpLabelDepth: (reason: string) => {
      tracker.labelDepthVersion += 1;
      tracker.bumpLabel(reason);
    },
  };
  return tracker;
};

// ---------------------------------------------------------------------------
// Structure key
// ---------------------------------------------------------------------------

/**
 * Count + material ids + world matrices, over BOTH pass sets that reach the
 * offscreen target: the tagged volume meshes AND the OCCLUDERS whose depth the
 * prepass writes into it. Catches structural changes (mount/unmount, material
 * rebuild, affine edit) that no version counter covers.
 *
 * Occluders are in the key because they are in the render. Keying only the
 * volume meshes meant hiding or showing a mesh layer left `decideVolumeFrame`
 * on "cached", so the old occlusion hole survived in the composited volume
 * until the camera moved — the "I have to pan for it to update" bug.
 * `collectPassSets` prunes invisible subtrees, so a hidden layer genuinely
 * leaves this set.
 */
export function buildVolumeStructureKey(
  sets: Pick<PassSets, "volumeMeshes" | "occluders">,
): string {
  return passStructureKey(sets.volumeMeshes, sets);
}

/** The same key for the label masks' target, over the same occluders. */
export function buildLabelStructureKey(
  sets: Pick<PassSets, "labelMeshes" | "occluders">,
): string {
  return passStructureKey(sets.labelMeshes, sets);
}

/**
 * May the image rays END at the masks? Only when nothing shows through any of
 * them: behind a faded mask the image must still be there to see. One depth
 * texture holds them all, so one faded mask turns it off for all.
 */
export function masksOcclude(labelMeshes: readonly THREE.Object3D[]): boolean {
  if (labelMeshes.length === 0) return false;
  return labelMeshes.every((mesh) => {
    const material = (mesh as THREE.Mesh).material as THREE.Material;
    const opacity = material.userData?.labelOpacity as { value: number } | undefined;
    return opacity !== undefined && opacity.value >= OPAQUE_MASK;
  });
}

/** A slider at its end, give or take its rounding. */
const OPAQUE_MASK = 0.999;

function passStructureKey(
  meshes: readonly THREE.Object3D[],
  sets: Pick<PassSets, "occluders">,
): string {
  let key = `${meshes.length}/${sets.occluders.length}`;
  for (let i = 0; i < meshes.length; i++) key += objectKey(meshes[i]);
  for (let i = 0; i < sets.occluders.length; i++) key += objectKey(sets.occluders[i]);
  return key;
}

const objectKey = (object: THREE.Object3D): string => {
  const material = (object as THREE.Mesh).material as
    | THREE.Material
    | THREE.Material[]
    | undefined;
  const id = Array.isArray(material) ? material.map((m) => m.uuid).join("+") : material?.uuid;
  return `|${id}:${object.matrixWorld.elements.join(",")}`;
};

// ---------------------------------------------------------------------------
// Target sizing
// ---------------------------------------------------------------------------

/**
 * Resolution scale of the volume target relative to the SETTLED drawing
 * buffer.
 *
 * SETTLED IS FULL RESOLUTION on every tier: under the demand frame loop plus
 * the R1 cache, a settled frame raymarches ONCE and is then composited from
 * cache for free — a permanently reduced settled resolution would trade away
 * fidelity for savings that the cache already provides. The reduction
 * applies only during CAMERA MOTION, where half-res raymarch (quarter the
 * fragments) is the win and softness is masked by the motion itself; the
 * settle edge flips back and renders one crisp frame (the QualityAdapter
 * restore philosophy).
 *
 * Streaming counts as active too. It did not at first: the thought was that a
 * slow-network session streams for seconds after a gesture, and a half-res
 * target would hide the progressive LOD sharpening. But a plan sized from
 * the card's memory streams for far longer than a 128 MiB one, and each
 * residency bump (150 ms) re-marched the whole volume at full resolution and
 * the plan's finest stride — the streaming window, not the gesture, became
 * the slow part of a large volume. At half res the bricks still visibly
 * land and sharpen; the drained edge renders one crisp frame, as the settle
 * edge does (the QualityAdapter restore philosophy).
 */
export function resolveVolumeScale(
  _tier: QualityTier,
  cameraMoving: boolean,
  streaming = false,
): number {
  return cameraMoving || streaming ? 0.5 : 1;
}

export type VolumeTargetSize = { width: number; height: number };

/**
 * Target size = scale × css size × SETTLED dpr, clamped component-wise to
 * the live drawing buffer. Anchoring to the settled DPR keeps the target
 * stable across the active-DPR ladder's canvas reallocations; the clamp
 * makes double-downscaling structurally impossible (when the canvas itself
 * drops to ladder 0.5 the volume target never exceeds it).
 */
export function resolveVolumeTargetSize(input: {
  cssWidth: number;
  cssHeight: number;
  settledDpr: number;
  bufferWidth: number;
  bufferHeight: number;
  scale: number;
}): VolumeTargetSize {
  // A NaN/zero input (a store not yet populated on the first frame) must
  // never poison the render target's allocation — degrade to 1px and let the
  // next frame resize.
  const finite = (value: number): number =>
    Number.isFinite(value) && value > 0 ? value : 1;
  const dpr = finite(input.settledDpr);
  const scale = finite(input.scale);
  const width = Math.round(finite(input.cssWidth) * dpr * scale);
  const height = Math.round(finite(input.cssHeight) * dpr * scale);
  return {
    width: Math.max(1, Math.min(width, Math.max(1, Math.floor(finite(input.bufferWidth))))),
    height: Math.max(1, Math.min(height, Math.max(1, Math.floor(finite(input.bufferHeight))))),
  };
}

export function needsTargetResize(
  current: VolumeTargetSize | null,
  next: VolumeTargetSize,
): boolean {
  return current === null || current.width !== next.width || current.height !== next.height;
}

/**
 * The DPR burst ladder's volume-pass feedforward (`predictBurstLadderScale`'s
 * ≥3-pass floor) exists purely for canvas-resolution raymarch fill cost. With
 * the volume target on, that cost lives in the low-res target instead — the
 * canvas ladder must not ALSO drop for it, so the feedforward sees one pass.
 */
export function ladderFeedforwardPassCount(
  volumeTargetEnabled: boolean,
  volumePassCount: number,
): number {
  return volumeTargetEnabled ? 1 : volumePassCount;
}

// ---------------------------------------------------------------------------
// Frame decision (R1)
// ---------------------------------------------------------------------------

/** Snapshot of every volume-image input the compositor can compare cheaply.
 * `cameraElements` are the 16 elements of projection × matrixWorldInverse
 * computed by the compositor itself (frame-accurate — viewStore's camera is
 * throttled and MUST NOT be used here); `structureKey` is
 * `buildVolumeStructureKey` over the pass sets collected during the visibility
 * traversal — tagged volume meshes AND depth-prepass occluders. */
export type VolumeFrameKey = {
  cameraElements: readonly number[];
  /**
   * Null = "not computed this frame".
   *
   * Building it walks every volume mesh and stringifies its world matrix, and
   * during a gesture the camera compare above it fails on essentially every
   * frame — so the string was built and thrown away ~60×/s. `decideVolumeFrame`
   * now resolves it lazily, leaving this null when it never got that far.
   *
   * Null is treated as CHANGED on both sides of the compare, so a skipped
   * computation can only ever cause an extra render, never a missed one —
   * the "any doubt → render" rule the whole cache is built on.
   */
  structureKey: string | null;
  residencyVersion: number;
  poolsVersion: number;
  qualityVersion: number;
  trackerVersion: number;
  targetWidth: number;
  targetHeight: number;
};

export type VolumeFrameDecision = { render: boolean; reason: string };

const sameElements = (a: readonly number[], b: readonly number[]): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

/**
 * Decide whether this frame re-renders the volume target. Exact compares,
 * threshold zero: a rare false-positive re-render costs one volume pass,
 * a false negative shows a stale image — correctness over savings, so every
 * doubtful input (cache off, no content yet, resize) forces a render.
 */
export function decideVolumeFrame(input: {
  cacheEnabled: boolean;
  hasTargetContent: boolean;
  /** `qualityGovernor.isStreaming()` — while bricks stream, EVERY invalidated
   * frame re-renders the volume. The streaming invalidates are already
   * coalesced upstream (`resolveStreamFrameAction`), and `residencyVersion`
   * is throttled on a SEPARATE timer, so keying on the version alone lets a
   * streamed frame arrive with an unchanged version and show stale bricks. */
  streaming: boolean;
  /**
   * While streaming: has the streaming cadence elapsed since the last volume
   * render (`streamRenderDue`)? Absent ⇒ true, the rule above verbatim.
   *
   * "EVERY invalidated frame" turned out to be far more frames than the ones
   * the residency manager asks for. Anything that requests a frame while
   * bricks stream — an overlay, a hover, a store write — got a full raymarch
   * of an unchanged camera, and a still camera over a loading volume ran at
   * the raymarch's rate (≈18 fps of 50 ms frames on an M2) instead of the
   * cadence it was designed for. Not due ⇒ the frame is decided by the exact
   * compares below like any other: a camera move, a uniform or a version
   * still renders at once, and what merely landed in the atlas waits for the
   * cadence. The CALLER owes a frame when it comes due.
   */
  streamRenderDue?: boolean;
  /** `structureKey` is a THUNK: only called if the cheaper checks all pass. */
  key: Omit<VolumeFrameKey, "structureKey"> & { structureKey: () => string };
  trackerReason: string;
  previous: VolumeFrameKey | null;
}): VolumeFrameDecision & {
  /** The key to remember for the next frame, with `structureKey` resolved iff
   * the decision actually needed it. */
  resolved: VolumeFrameKey;
} {
  const { cacheEnabled, hasTargetContent, streaming, key, trackerReason, previous } = input;
  const streamRenderDue = input.streamRenderDue ?? true;
  // ONE object per frame (it becomes next frame's `previous`); the thunk
  // result lands in it lazily. `cameraElements` is kept by reference — the
  // caller owns that buffer and must not overwrite it while it is `previous`.
  const resolved: VolumeFrameKey = {
    cameraElements: key.cameraElements,
    structureKey: null,
    residencyVersion: key.residencyVersion,
    poolsVersion: key.poolsVersion,
    qualityVersion: key.qualityVersion,
    trackerVersion: key.trackerVersion,
    targetWidth: key.targetWidth,
    targetHeight: key.targetHeight,
  };
  const resolve = (): string => (resolved.structureKey ??= key.structureKey());
  const out = (decision: VolumeFrameDecision) => ({
    render: decision.render,
    reason: decision.reason,
    resolved,
  });
  if (!cacheEnabled) return out({ render: true, reason: "cache-off" });
  if (!hasTargetContent) return out({ render: true, reason: "no-content" });
  if (previous === null) return out({ render: true, reason: "no-previous" });
  if (streaming && streamRenderDue) return out({ render: true, reason: "streaming" });
  if (key.targetWidth !== previous.targetWidth || key.targetHeight !== previous.targetHeight)
    return out({ render: true, reason: "resize" });
  if (!key.cameraElements.every(Number.isFinite))
    return out({ render: true, reason: "camera-invalid" });
  if (!sameElements(key.cameraElements, previous.cameraElements))
    return out({ render: true, reason: "camera" });
  // Everything below here needs the structure key. Resolve BEFORE comparing:
  // `||` short-circuits, so testing `previous.structureKey === null` first left
  // this frame's key unresolved too — and the next frame would then see null
  // again and re-render, forever. The cache would never re-establish after a
  // single gesture frame.
  const currentStructure = resolve();
  // A previous frame that skipped the computation counts as changed.
  if (previous.structureKey === null || currentStructure !== previous.structureKey)
    return out({ render: true, reason: "structure" });
  if (key.residencyVersion !== previous.residencyVersion)
    return out({ render: true, reason: "residency" });
  if (key.poolsVersion !== previous.poolsVersion) return out({ render: true, reason: "pools" });
  if (key.qualityVersion !== previous.qualityVersion)
    return out({ render: true, reason: "quality" });
  if (key.trackerVersion !== previous.trackerVersion)
    return out({ render: true, reason: `uniforms:${trackerReason}` });
  return out({ render: false, reason: "cached" });
}

// ---------------------------------------------------------------------------
// Settle refinement ladder (progressive settled quality)
// ---------------------------------------------------------------------------

/** Quiet time between ladder stages: longer than a frame and the 150 ms
 * cameraMoving trailing debounce (a resumed gesture never queues behind a
 * 4× frame), shorter than QualityAdapter's 500 ms DPR restore so the ladder
 * interleaves with the restore's resize render — each qualifying render
 * clears and re-arms the timer, so a stage fires only after 200 ms of true
 * quiet following the LAST settled render. */
export const SETTLE_REFINE_DELAY_MS = 200;

export type SettleRefineAction = "reset" | "advance" | "hold";

/**
 * Per-frame ladder decision, evaluated by the compositor AFTER the render
 * block. "advance": schedule stage+1 after SETTLE_REFINE_DELAY_MS (the shell
 * re-checks motion/streaming when the timer fires). "reset": drop to stage 0
 * immediately. Gates:
 *  - `!enabled` must RESET a held stage, not hold it — otherwise toggling
 *    the flag off freezes the boosted budget;
 *  - `!cacheEnabled` likewise: with the R1 cache off every invalidated frame
 *    re-renders, and a boosted budget would tax all of them with nothing
 *    amortizing it;
 *  - motion/streaming reset (the resumed gesture pays the normal active
 *    budget — resolveMaxRaySteps ignores the stage while active — but the
 *    NEXT settle must restart the ladder from 0, not jump to 4×);
 *  - only a completed FULL-RES render (scale 1) arms an advance.
 */
export function decideSettleRefine(input: {
  cameraMoving: boolean;
  streaming: boolean;
  enabled: boolean;
  cacheEnabled: boolean;
  renderedThisFrame: boolean;
  scale: number;
  /** Live drawing-buffer DPR has reached the settled DPR. Until
   * QualityAdapter's 500 ms restore lands, the target is clamped to the
   * reduced buffer — boosted ladder renders spent there would be thrown
   * away by the restore's resize re-render, degenerating the progressive
   * de-graining into one un-amortized heavy frame. HOLD (don't reset):
   * the restore's own invalidate produces the full-res render that then
   * arms the ladder. */
  atSettledDpr: boolean;
  stage: number;
  maxStages: number;
}): SettleRefineAction {
  const { cameraMoving, streaming, enabled, cacheEnabled } = input;
  if (!enabled || !cacheEnabled) return input.stage > 0 ? "reset" : "hold";
  if (cameraMoving || streaming) return input.stage > 0 ? "reset" : "hold";
  if (!input.renderedThisFrame || input.scale !== 1 || !input.atSettledDpr) return "hold";
  if (input.stage >= input.maxStages) return "hold";
  return "advance";
}

// ---------------------------------------------------------------------------
// Settle accumulation (R12): refine a settled frame over several cheap frames
// ---------------------------------------------------------------------------

/**
 * Kill switch (compile-time). On: a settled frame whose volumes are all MAX
 * projections is refined by ACCUMULATION instead of by the ladder's one
 * double-cost render — the compositor re-marches it `SETTLE_ACCUM_FRAMES − 1`
 * more times at the ORDINARY step budget, each with the jitter moved by a
 * fraction of the pitch, and keeps the per-texel max. Every frame costs what
 * the settled render cost, so a gesture never queues behind a heavier one,
 * and scenes the ladder had to refuse (2 × cost over budget) still refine.
 * Off, or with any VOLUME / ISO member on screen: the ladder, as before.
 */
export const SETTLE_ACCUMULATE = true;

/** Renders that make up one refined frame: the settled one plus the extras.
 * Four phases of the pitch ≈ the sample density of a 4× step budget. */
export const SETTLE_ACCUM_FRAMES = 4;

/** Pause between two accumulation renders — long enough for an input event
 * to land in between, so a new gesture waits for ONE ordinary render. */
export const SETTLE_ACCUM_INTERVAL_MS = 30;

/** Jitter phase of accumulation render `index` (1-based; 0 is the settled
 * render itself, which keeps the unshifted, motion-invariant jitter). */
export const settleAccumPhase = (index: number, frames = SETTLE_ACCUM_FRAMES): number =>
  (((index % frames) + frames) % frames) / frames;

export type SettleAccumAction =
  /** A fresh settled render is in the target: start counting from it. */
  | "base"
  /** Whatever was accumulated no longer describes the frame: forget it. */
  | "reset"
  /** Render one more jittered frame and max it into the target. */
  | "accumulate"
  | "hold";

/**
 * Per-frame accumulation decision, evaluated AFTER the volume-frame decision.
 *
 *  - `quiet`: settled, full resolution, at the settled DPR, not streaming, no
 *    depth view, every volume a max projection — the only state in which the
 *    target may be refined at all.
 *  - `rendered`: this frame re-rendered the target (anything changed). The
 *    render REPLACED it, so it is the new base when quiet, and nothing when
 *    not. It always wins over `due`: an accumulation frame is only ever added
 *    to the exact frame it was scheduled for.
 *  - `due`: the shell's timer asked for the next accumulation frame.
 *  - `done`: extra frames already merged onto the base; −1 = no base.
 */
export function decideSettleAccumulate(input: {
  enabled: boolean;
  quiet: boolean;
  rendered: boolean;
  due: boolean;
  done: number;
  frames?: number;
}): SettleAccumAction {
  const frames = input.frames ?? SETTLE_ACCUM_FRAMES;
  if (!input.enabled || !input.quiet) return input.done >= 0 ? "reset" : "hold";
  if (input.rendered) return "base";
  if (input.due && input.done >= 0 && input.done < frames - 1) return "accumulate";
  return "hold";
}

// ---------------------------------------------------------------------------
// Settled-render cost: is a ladder stage affordable?
// ---------------------------------------------------------------------------

/**
 * Wall-clock budget for ONE ladder stage render. A stage is an idle-time
 * luxury: it must never be the frame the next gesture queues behind. Two and
 * a half 60 Hz frames — a settled render that fits one vsync qualifies (its
 * probe reads ~17 ms, doubled ~33), one that spills into a second does not.
 */
export const SETTLE_REFINE_FRAME_BUDGET_MS = 40;

/**
 * Frames the meter watches after a settled render. The GPU finishes a heavy
 * frame long after `gl.render` returned, and the browser throttles the
 * following animation frames until it has — so the cost shows up as the
 * delta to the NEXT frame, or the one after, depending on how many frames
 * the compositor lets run ahead. Two probe frames (cached composites, cheap)
 * and the larger delta is the cost.
 */
export const SETTLED_RENDER_PROBE_FRAMES = 2;

export type SettledRenderMeter = {
  /**
   * Once per compositor frame, after the render block, with the frame's
   * timestamp and whether THIS frame rendered the target settled (scale 1,
   * no motion, no streaming). `probe` asks the shell for one more frame.
   */
  onFrame(nowMs: number, renderedSettled: boolean): { probe: boolean };
  /** Measured cost of the latest settled render; null until one completed. */
  costMs(): number | null;
};

export const createSettledRenderMeter = (): SettledRenderMeter => {
  let lastFrameAt: number | null = null;
  let probesLeft = 0;
  let pending = 0;
  let cost: number | null = null;
  return {
    onFrame: (nowMs, renderedSettled) => {
      if (probesLeft > 0 && lastFrameAt !== null) {
        pending = Math.max(pending, nowMs - lastFrameAt);
        probesLeft -= 1;
        if (probesLeft === 0) cost = pending;
      }
      if (renderedSettled) {
        probesLeft = SETTLED_RENDER_PROBE_FRAMES;
        pending = 0;
      }
      lastFrameAt = nowMs;
      return { probe: probesLeft > 0 };
    },
    costMs: () => cost,
  };
};

/**
 * May the ladder advance to `nextStage`? Stage n doubles the step ceiling n
 * times, so its render costs up to 2ⁿ × the settled render that was measured
 * (less where rays exit at bounds first). Unmeasured means no: a settled
 * image a little grainier is cheaper than a stage render of unknown length.
 */
export function settleRefineAffordable(input: {
  settledRenderMs: number | null;
  nextStage: number;
  budgetMs?: number;
}): boolean {
  const budgetMs = input.budgetMs ?? SETTLE_REFINE_FRAME_BUDGET_MS;
  if (input.settledRenderMs === null) return false;
  return input.settledRenderMs * 2 ** Math.max(0, input.nextStage) <= budgetMs;
}

// ---------------------------------------------------------------------------
// Stats (DebugPanel report)
// ---------------------------------------------------------------------------

export type VolumeCompositorReport = {
  enabled: boolean;
  cacheEnabled: boolean;
  depthPrepass: boolean;
  /** True after the shell hit an error and fell back to plain rendering. */
  broken: boolean;
  lastError: string | null;
  targetWidth: number;
  targetHeight: number;
  scale: number;
  volumeRenders: number;
  cachedComposites: number;
  lastRenderReason: string;
  /** Settle refinement ladder stage the governor currently holds. */
  settleRefineStage: number;
  /** Measured cost of the latest settled render (`createSettledRenderMeter`);
   * null until one completed. What the ladder gate reads. */
  settledRenderMs: number | null;
  /** Settle accumulation (R12): jittered frames merged onto the settled
   * render now in the target; −1 = none (moving, streaming, or not eligible). */
  settleAccumFrames?: number;
};

export type VolumeCompositorStats = {
  onFrame: (decision: VolumeFrameDecision) => void;
  volumeRenders: () => number;
  cachedComposites: () => number;
  lastRenderReason: () => string;
};

export const createCompositorStats = (): VolumeCompositorStats => {
  let volumeRenders = 0;
  let cachedComposites = 0;
  let lastRenderReason = "none";
  return {
    onFrame: (decision) => {
      if (decision.render) {
        volumeRenders += 1;
        lastRenderReason = decision.reason;
      } else {
        cachedComposites += 1;
      }
    },
    volumeRenders: () => volumeRenders,
    cachedComposites: () => cachedComposites,
    lastRenderReason: () => lastRenderReason,
  };
};

/**
 * Share of the streaming cadence (`residencyBumpMs`) after which the volume
 * may re-render for streamed bricks alone. Below 1 on purpose: the residency
 * manager's own frames arrive ON the cadence, measured on its clock, and a
 * compositor that waited the full interval on a slightly later clock would
 * skip every other one of them.
 */
export const STREAM_RENDER_CADENCE_SHARE = 0.75;

/** See `decideVolumeFrame`'s `streamRenderDue`. */
export function streamRenderDue(nowMs: number, lastVolumeRenderAtMs: number, cadenceMs: number): boolean {
  return nowMs - lastVolumeRenderAtMs >= STREAM_RENDER_CADENCE_SHARE * cadenceMs;
}
