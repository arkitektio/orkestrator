import { useEffect, useId, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";

import { useModeStore } from "../../../platform/stores/modeStore";
import { useSceneStore, useSceneStoreApi } from "../../../platform/stores/sceneStore";
import { useViewerStore } from "../../../platform/stores/viewerStore";
import { chunkStrides, parseChunkKey } from "../grid/chunks";
import { colorizePlane } from "../render/draftColors";
import { DRAFT_RENDER_ORDER } from "../render/renderOrder";
import { DRAFT_TILE, UNLOADED_ID, chunksOnPlane, type MaskEditor, type MaskPlane } from "../session/maskEditor";
import { ZOOM_IN_MESSAGE, viewRect } from "../session/viewRect";
import {
  depthReachOf,
  planeFrame,
  planeFrameKey,
  planeOnSlice,
  planeQuadMatrix,
  planesThroughWorld,
  samePlane,
  type PlaneFrame,
} from "../session/planeMapping";
import { useMaskDesignStore, useMaskDesignStoreApi, type MaskSession } from "../store/maskDesignStore";
import { boxPlanePolygon, boxTouchesPlane, slicePlaneOf } from "../../../platform/coords/slicePlane";
import {
  chunksInBounds,
  cutBounds,
  inPlaneVoxelSize,
  isFrameOblique,
  latticeShapeOf,
  sampleCut,
  type WorldRect,
} from "../session/cut";
import { stackAccess } from "../tools/cutTools";
import { MaskCapture } from "./MaskCapture";

/**
 * The mask session in the flat view: the draft (one textured quad per touched
 * chunk on the current plane, coloured as the label layer will colour it) and
 * the capture plane the held tools draw through. 2D only — mounted by
 * `shell/TwoDScene.tsx`, and only while a mask session is open.
 *
 * It may be mounted more than once on ONE session: each of the quad's slice
 * panels is a 2D scope of its own, given the page scope's mask store
 * (`shell/quad`). The plane comes from the scope it is mounted in — its
 * layer's axes and affine, its slice — so each panel paints its own plane of
 * the same voxels, and a stroke in one shows where the others cross it.
 */
export const MaskDesignSession = () => {
  const session = useMaskDesignStore((s) => s.session);
  const target = useModeStore((s) => s.designTarget);
  if (!session || target !== "mask") return null;
  return <MaskPlaneSession session={session} />;
};

/** The frame the session's source layer gives this scope, stable while what it is built from is. */
const useSessionFrame = (session: MaskSession): PlaneFrame | null => {
  const sceneApi = useSceneStoreApi();
  const dimSelections = useViewerStore((s) => s.dimSelections);
  // A SCALAR key, not the layer: the layer object is replaced on every
  // contrast tick, and a new frame redraws the whole draft.
  const frameKey = useSceneStore((s) => {
    const layer = s.layers.find((candidate) => candidate.id === session.sourceLayerId);
    return layer ? planeFrameKey(layer, dimSelections) : null;
  });
  const frame = useMemo(() => {
    const layer = sceneApi.getState().layers.find((candidate) => candidate.id === session.sourceLayerId);
    return frameKey !== null && layer ? planeFrame(layer, session.grid, dimSelections) : null;
    // The key STANDS FOR the layer and the selections it reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey, session.grid, session.sourceLayerId, sceneApi]);
  return frame;
};

const MaskPlaneSession = ({ session }: { session: MaskSession }) => {
  const currentZ = useViewerStore((s) => s.currentZ);
  const interactionMode = useModeStore((s) => s.interactionMode);
  const committing = useMaskDesignStore((s) => s.committing);
  const frame = useSessionFrame(session);
  const plane = useMemo(() => (frame ? planeOnSlice(frame, currentZ) : null), [frame, currentZ]);
  const maskApi = useMaskDesignStoreApi();
  // The slice the one-key actions act on follows this view as it steps — when
  // it is this view's (the pointer was last here), or nobody's yet.
  useEffect(() => {
    if (!frame || !plane) return;
    const focus = maskApi.getState().focus;
    if (focus && (focus.plane.xAxis !== plane.xAxis || focus.plane.yAxis !== plane.yAxis)) return;
    if (focus && samePlane(focus.plane, plane)) return;
    maskApi.getState().setFocus({ plane, depth: depthReachOf(frame) });
  }, [frame, plane, maskApi]);
  if (!frame) return null;
  // A stack tilted against the view is cut, as the flat view cuts its bricks:
  // no one slice of it is on screen (`session/cut.ts`).
  if (isFrameOblique(frame)) {
    return (
      <>
        <DraftCutOverlay frame={frame} viewZ={currentZ} />
        {session.base && <BaseCutLoader frame={frame} viewZ={currentZ} />}
        {interactionMode === "DESIGN" && !committing && <MaskCapture frame={frame} session={session} />}
      </>
    );
  }
  return (
    <>
      {plane && <DraftMaskOverlay frame={frame} plane={plane} />}
      {plane && session.base && <BaseViewportLoader frame={frame} plane={plane} />}
      {interactionMode === "DESIGN" && !committing && <MaskCapture frame={frame} session={session} />}
    </>
  );
};

/**
 * The draft in a 3D view: where the three planes of the grid through `point`
 * (this scope's three-space) cut it. For a view that draws slices somewhere
 * else — the quad's 3D panel, whose point is the quad's cursor — so what is
 * painted in the slice panels shows where it sits in the volume. It draws
 * what the session holds and loads nothing; drawn over the volume, not into
 * it (the draft never tests depth).
 */
export const MaskDraftThroughPoint = ({ point }: { point: readonly [number, number, number] | null }) => {
  const session = useMaskDesignStore((s) => s.session);
  if (!session || !point) return null;
  return <DraftThroughPoint session={session} point={point} />;
};

const DraftThroughPoint = ({ session, point }: { session: MaskSession; point: readonly [number, number, number] }) => {
  const frame = useSessionFrame(session);
  const found = frame ? planesThroughWorld(frame, point) : [];
  // The planes move only when the point enters another voxel: keep their identity until then.
  const key = found.map((plane) => `${plane.xAxis}.${plane.yAxis}|${plane.fixed.join(",")}`).join(";");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const planes = useMemo(() => found, [key]);
  if (!frame) return null;
  return (
    <>
      {planes.map((plane) => (
        <DraftMaskOverlay key={`${plane.xAxis}.${plane.yAxis}`} frame={frame} plane={plane} />
      ))}
    </>
  );
};

// ── the base, as far as the view reaches ─────────────────────────────────

/** How often the loader looks at the view, at most. */
const VIEW_CHECK_MS = 150;
/** What the view may ask the base for at once; past it, the session asks to zoom in. */
const VIEW_BUDGET_BYTES = 256 * 1024 * 1024;

/**
 * Editing, the base mask loads where the view is: the chunks of the plane on
 * screen, nearest the centre first, with a margin so a pan finds them ready.
 * Queued chunks no view wants any more are dropped (`BaseMask.want`: the
 * quad's panels each run one of these). Zoomed out past `VIEW_BUDGET_BYTES`
 * nothing new is asked for, and the toolbar says why while any view is.
 */
const BaseViewportLoader = ({ frame, plane }: { frame: PlaneFrame; plane: MaskPlane }) => {
  const baseMask = useMaskDesignStore((s) => s.baseMask);
  const editor = useMaskDesignStore((s) => s.editor);
  const maskApi = useMaskDesignStoreApi();
  const last = useRef({ at: 0, key: "" });
  const view = useId();

  useEffect(() => {
    if (!baseMask) return;
    return () => {
      baseMask.release(view);
      const state = maskApi.getState();
      if (!baseMask.anyOverBudget && state.message === ZOOM_IN_MESSAGE) state.setMessage(null);
    };
  }, [baseMask, view, maskApi]);

  useFrame(({ camera }) => {
    if (!baseMask || !editor) return;
    const now = performance.now();
    if (now - last.current.at < VIEW_CHECK_MS) return;
    last.current.at = now;
    const rect = viewRect(camera, frame, 0.25);
    if (!rect) return;
    // The revision too: an undo can hand a chunk back to a base copy evicted meanwhile.
    const key = `${plane.fixed.join(",")}|${Math.floor(rect.minX)},${Math.floor(rect.minY)},${Math.floor(rect.maxX)},${Math.floor(rect.maxY)}|${maskApi.getState().revision}`;
    if (key === last.current.key) return;
    last.current.key = key;
    const keys = editor.chunksIn(plane, rect);
    const chunkBytes = editor.delta.chunkLength * 4;
    const state = maskApi.getState();
    if (keys.length * chunkBytes > VIEW_BUDGET_BYTES) {
      baseMask.overBudget(view);
      if (state.message !== ZOOM_IN_MESSAGE) state.setMessage(ZOOM_IN_MESSAGE);
      return;
    }
    const cx = (rect.minX + rect.maxX) / 2;
    const cy = (rect.minY + rect.maxY) / 2;
    const { chunks } = editor.grid;
    const distance = (chunk: string) => {
      const coord = parseChunkKey(chunk);
      return Math.hypot(
        (coord[plane.xAxis] + 0.5) * chunks[plane.xAxis] - cx,
        (coord[plane.yAxis] + 0.5) * chunks[plane.yAxis] - cy,
      );
    };
    baseMask.want(view, [...keys].sort((a, b) => distance(a) - distance(b)));
    if (!baseMask.anyOverBudget && state.message === ZOOM_IN_MESSAGE) state.setMessage(null);
  });
  return null;
};

// ── the draft ──────────────────────────────────────────────────────────────

type Tile = {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  texture: THREE.DataTexture;
  version: number;
  plane: MaskPlane;
  frame: PlaneFrame;
  outline: boolean;
};

const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);

const disposeTile = (tile: Tile) => {
  tile.texture.dispose();
  tile.mesh.material.dispose();
};

const DraftMaskOverlay = ({ frame, plane }: { frame: PlaneFrame; plane: MaskPlane }) => {
  const editor = useMaskDesignStore((s) => s.editor);
  const revision = useMaskDesignStore((s) => s.revision);
  const opacity = useMaskDesignStore((s) => s.draftOpacity);
  const outline = useMaskDesignStore((s) => s.draftOutline);
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const tiles = useRef(new Map<string, Tile>());

  useEffect(() => {
    const group = groupRef.current;
    if (!group || !editor) return;
    const { chunks } = editor.grid;
    const shape = editor.shape;
    const wanted = new Map<string, { chunk: string; tx: number; ty: number }>();
    for (const chunk of chunksOnPlane(editor, plane)) {
      const coord = parseChunkKey(chunk);
      const width = Math.min(chunks[plane.xAxis], shape[plane.xAxis] - coord[plane.xAxis] * chunks[plane.xAxis]);
      const height = Math.min(chunks[plane.yAxis], shape[plane.yAxis] - coord[plane.yAxis] * chunks[plane.yAxis]);
      for (let ty = 0; ty * DRAFT_TILE < height; ty++) {
        for (let tx = 0; tx * DRAFT_TILE < width; tx++) wanted.set(`${chunk}#${tx}.${ty}`, { chunk, tx, ty });
      }
    }
    for (const [key, tile] of tiles.current) {
      if (wanted.has(key)) continue;
      group.remove(tile.mesh);
      disposeTile(tile);
      tiles.current.delete(key);
    }
    for (const [key, { chunk, tx, ty }] of wanted) {
      const version = editor.versionOf(chunk, plane, tx, ty);
      const tile = tiles.current.get(key);
      if (tile && tile.version === version && tile.frame === frame && tile.outline === outline && samePlane(tile.plane, plane)) continue;
      const next = drawTile(editor, frame, plane, chunk, tx, ty, tile, outline);
      if (!next) continue;
      next.mesh.material.opacity = opacity;
      if (!tile) group.add(next.mesh);
      tiles.current.set(key, { ...next, version });
    }
    invalidate();
  }, [editor, revision, plane, frame, opacity, outline, invalidate]);

  useEffect(() => {
    for (const tile of tiles.current.values()) tile.mesh.material.opacity = opacity;
    invalidate();
  }, [opacity, invalidate]);

  useEffect(() => {
    const owned = tiles.current;
    return () => {
      for (const tile of owned.values()) disposeTile(tile);
      owned.clear();
    };
  }, []);

  return <group ref={groupRef} />;
};

/** (Re)draw one `DRAFT_TILE` of a chunk's slice of the plane into its quad. */
const drawTile = (
  editor: MaskEditor,
  frame: PlaneFrame,
  plane: MaskPlane,
  key: string,
  tx: number,
  ty: number,
  tile: Tile | undefined,
  outline: boolean,
): Omit<Tile, "version"> | null => {
  const buffer = editor.chunk(key);
  if (!buffer) return null;
  const { chunks } = editor.grid;
  const shape = editor.shape;
  const strides = chunkStrides(chunks);
  const coord = parseChunkKey(key);
  const { xAxis, yAxis } = plane;
  const chunkX = coord[xAxis] * chunks[xAxis];
  const chunkY = coord[yAxis] * chunks[yAxis];
  const inX = tx * DRAFT_TILE;
  const inY = ty * DRAFT_TILE;
  const originX = chunkX + inX;
  const originY = chunkY + inY;
  const width = Math.min(DRAFT_TILE, chunks[xAxis] - inX, shape[xAxis] - originX);
  const height = Math.min(DRAFT_TILE, chunks[yAxis] - inY, shape[yAxis] - originY);
  if (width <= 0 || height <= 0) return null;
  // Before anything is allocated: a plane this frame cannot place draws nothing.
  if (!planeQuadMatrix(frame, plane, originX, originY, width, height)) return null;
  let base = 0;
  plane.fixed.forEach((value, axis) => {
    if (axis === xAxis || axis === yAxis) return;
    base += (value - coord[axis] * chunks[axis]) * strides[axis];
  });
  const sx = strides[xAxis];
  const sy = strides[yAxis];
  // Through the session's id map: a merged object draws as its target, a deleted one not at all.
  const inChunk = (i: number, j: number) => editor.mapId(buffer[base + (inX + i) * sx + (inY + j) * sy]);
  // Outlines ask one voxel past the tile: through the plane, which crosses chunks.
  const access = outline ? editor.plane(plane) : null;
  const read = access
    ? (i: number, j: number) =>
        i >= 0 && j >= 0 && i < width && j < height ? inChunk(i, j) : access.read(originX + i, originY + j)
    : inChunk;
  const edges = outline ? { unknown: UNLOADED_ID } : null;

  let texture = tile?.texture;
  if (texture && texture.image.width === width && texture.image.height === height) {
    colorizePlane(read, width, height, 1, texture.image.data as Uint8Array, edges);
  } else {
    texture?.dispose();
    texture = new THREE.DataTexture(colorizePlane(read, width, height, 1, undefined, edges), width, height, THREE.RGBAFormat);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
  }
  texture.needsUpdate = true;

  let mesh = tile?.mesh;
  if (!mesh) {
    mesh = new THREE.Mesh(
      UNIT_PLANE,
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = DRAFT_RENDER_ORDER;
  }
  if (mesh.material.map !== texture) {
    mesh.material.map = texture;
    mesh.material.needsUpdate = true;
  }
  const placement = planeQuadMatrix(frame, plane, originX, originY, width, height);
  if (!placement) return null;
  mesh.matrix.copy(frame.latticeToWorld).multiply(placement);
  mesh.matrixWorldNeedsUpdate = true;
  return { mesh, texture, plane, frame, outline };
};

// ── a stack tilted against the view ──────────────────────────────────────

/** Samples a side of one cut tile. */
const CUT_TILE = 256;
/** Most samples across the whole cut, per side: past it, a sample covers more than a voxel. */
const MAX_CUT_SAMPLES = 4096;

/** The view's plane through the mask's box: its world x / y bounds, or null where it misses the mask. */
const cutRectOf = (frame: PlaneFrame, viewZ: number): WorldRect | null => {
  const polygon = boxPlanePolygon({ min: [0, 0, 0], max: latticeShapeOf(frame) }, slicePlaneOf(frame.latticeToWorld, viewZ));
  if (polygon.length === 0) return null;
  const point = new THREE.Vector3();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of polygon) {
    point.set(p[0], p[1], p[2]).applyMatrix4(frame.latticeToWorld);
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
};

type CutTile = {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  texture: THREE.DataTexture;
  version: number;
  stamp: string;
};

/**
 * The draft of an oblique stack: the view's plane sampled through the mask,
 * one sample per voxel across the view, in tiles laid straight on the plane.
 * A tile is drawn where the session holds a chunk it cuts, and drawn again
 * when one of them changes (`MaskEditor.chunkVersion`).
 */
const DraftCutOverlay = ({ frame, viewZ }: { frame: PlaneFrame; viewZ: number }) => {
  const editor = useMaskDesignStore((s) => s.editor);
  const revision = useMaskDesignStore((s) => s.revision);
  const opacity = useMaskDesignStore((s) => s.draftOpacity);
  const outline = useMaskDesignStore((s) => s.draftOutline);
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const tiles = useRef(new Map<string, CutTile>());

  useEffect(() => {
    const group = groupRef.current;
    if (!group || !editor) return;
    const wanted = new Set<string>();
    const rect = cutRectOf(frame, viewZ);
    if (rect && rect.width > 0 && rect.height > 0) {
      const pitch = Math.max(inPlaneVoxelSize(frame), rect.width / MAX_CUT_SAMPLES, rect.height / MAX_CUT_SAMPLES);
      const columns = Math.max(1, Math.ceil(rect.width / pitch));
      const rows = Math.max(1, Math.ceil(rect.height / pitch));
      const stamp = `${viewZ}|${pitch}|${outline}`;
      const access = stackAccess(editor, frame);
      for (let tr = 0; tr * CUT_TILE < rows; tr++) {
        for (let tc = 0; tc * CUT_TILE < columns; tc++) {
          const cols = Math.min(CUT_TILE, columns - tc * CUT_TILE);
          const rws = Math.min(CUT_TILE, rows - tr * CUT_TILE);
          const tile: WorldRect = { x: rect.x + tc * CUT_TILE * pitch, y: rect.y + tr * CUT_TILE * pitch, width: cols * pitch, height: rws * pitch };
          const corners = [
            [tile.x, tile.y],
            [tile.x + tile.width, tile.y],
            [tile.x + tile.width, tile.y + tile.height],
            [tile.x, tile.y + tile.height],
          ] as const;
          const bounds = cutBounds(frame, viewZ, { kind: "polygon", points: corners }, null);
          if (!bounds) continue;
          const held = chunksInBounds(editor, frame, bounds).filter((key) => editor.chunk(key));
          if (held.length === 0) continue;
          const key = `${tc}.${tr}`;
          wanted.add(key);
          const version = Math.max(...held.map((chunk) => editor.chunkVersion(chunk)));
          const existing = tiles.current.get(key);
          if (existing && existing.version === version && existing.stamp === stamp) continue;
          // Not loaded reads as nothing here; as a neighbour it is no edge.
          const ids = sampleCut(frame, viewZ, tile, cols, rws, access.read);
          const read = (i: number, j: number) => {
            if (i < 0 || j < 0 || i >= cols || j >= rws) return UNLOADED_ID;
            const id = ids[j * cols + i];
            return id === UNLOADED_ID ? 0 : id;
          };
          const edges = outline ? { unknown: UNLOADED_ID } : null;
          let texture = existing?.texture;
          if (texture && texture.image.width === cols && texture.image.height === rws) {
            colorizePlane(read, cols, rws, 1, texture.image.data as Uint8Array, edges);
          } else {
            texture?.dispose();
            texture = new THREE.DataTexture(colorizePlane(read, cols, rws, 1, undefined, edges), cols, rws, THREE.RGBAFormat);
            texture.magFilter = THREE.NearestFilter;
            texture.minFilter = THREE.NearestFilter;
            texture.generateMipmaps = false;
          }
          texture.needsUpdate = true;
          let mesh = existing?.mesh;
          if (!mesh) {
            mesh = new THREE.Mesh(
              UNIT_PLANE,
              new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
            );
            mesh.matrixAutoUpdate = false;
            mesh.renderOrder = DRAFT_RENDER_ORDER;
            group.add(mesh);
          }
          if (mesh.material.map !== texture) {
            mesh.material.map = texture;
            mesh.material.needsUpdate = true;
          }
          mesh.material.opacity = opacity;
          mesh.matrix
            .makeTranslation(tile.x + tile.width / 2, tile.y + tile.height / 2, viewZ)
            .multiply(new THREE.Matrix4().makeScale(tile.width, tile.height, 1));
          mesh.matrixWorldNeedsUpdate = true;
          tiles.current.set(key, { mesh, texture, version, stamp });
        }
      }
    }
    for (const [key, tile] of tiles.current) {
      if (wanted.has(key)) continue;
      group.remove(tile.mesh);
      tile.texture.dispose();
      tile.mesh.material.dispose();
      tiles.current.delete(key);
    }
    invalidate();
  }, [editor, revision, frame, viewZ, opacity, outline, invalidate]);

  useEffect(() => {
    const owned = tiles.current;
    return () => {
      for (const tile of owned.values()) {
        tile.texture.dispose();
        tile.mesh.material.dispose();
      }
      owned.clear();
    };
  }, []);

  return <group ref={groupRef} />;
};

const viewCorner = new THREE.Vector3();

/**
 * `BaseViewportLoader` for an oblique stack: the chunks the view's plane cuts
 * where the view looks, nearest its centre first.
 */
const BaseCutLoader = ({ frame, viewZ }: { frame: PlaneFrame; viewZ: number }) => {
  const baseMask = useMaskDesignStore((s) => s.baseMask);
  const editor = useMaskDesignStore((s) => s.editor);
  const maskApi = useMaskDesignStoreApi();
  const last = useRef({ at: 0, key: "" });
  const view = useId();

  useEffect(() => {
    if (!baseMask) return;
    return () => {
      baseMask.release(view);
      const state = maskApi.getState();
      if (!baseMask.anyOverBudget && state.message === ZOOM_IN_MESSAGE) state.setMessage(null);
    };
  }, [baseMask, view, maskApi]);

  useFrame(({ camera }) => {
    if (!baseMask || !editor) return;
    const now = performance.now();
    if (now - last.current.at < VIEW_CHECK_MS) return;
    last.current.at = now;
    const xs: number[] = [];
    const ys: number[] = [];
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      viewCorner.set(x, y, 0).unproject(camera);
      if (!Number.isFinite(viewCorner.x) || !Number.isFinite(viewCorner.y)) return;
      xs.push(viewCorner.x);
      ys.push(viewCorner.y);
    }
    const padX = (Math.max(...xs) - Math.min(...xs)) * 0.25;
    const padY = (Math.max(...ys) - Math.min(...ys)) * 0.25;
    const [minX, maxX, minY, maxY] = [Math.min(...xs) - padX, Math.max(...xs) + padX, Math.min(...ys) - padY, Math.max(...ys) + padY];
    const corners = [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]] as const;
    const bounds = cutBounds(frame, viewZ, { kind: "polygon", points: corners }, null);
    const key = `${viewZ}|${bounds ? [...bounds.min, ...bounds.max].join(",") : "none"}|${maskApi.getState().revision}`;
    if (key === last.current.key) return;
    last.current.key = key;
    if (!bounds) return;
    // Only the chunks the plane passes through, not the whole box around it.
    const plane = slicePlaneOf(frame.latticeToWorld, viewZ);
    const { chunks } = editor.grid;
    const axes = [frame.xAxis, frame.yAxis, frame.zAxis];
    const boxOf = (chunk: string) => {
      const coord = parseChunkKey(chunk);
      const min = axes.map((axis) => (axis === null ? 0 : coord[axis] * chunks[axis]));
      const max = axes.map((axis, slot) => (axis === null ? 1 : min[slot] + chunks[axis]));
      return { min, max };
    };
    const keys = chunksInBounds(editor, frame, bounds).filter((chunk) => boxTouchesPlane(boxOf(chunk), plane, 1));
    const state = maskApi.getState();
    if (keys.length * editor.delta.chunkLength * 4 > VIEW_BUDGET_BYTES) {
      baseMask.overBudget(view);
      if (state.message !== ZOOM_IN_MESSAGE) state.setMessage(ZOOM_IN_MESSAGE);
      return;
    }
    const centre = new THREE.Vector3((minX + maxX) / 2, (minY + maxY) / 2, viewZ).applyMatrix4(frame.worldToLattice);
    const distance = (chunk: string) => {
      const { min, max } = boxOf(chunk);
      return Math.hypot((min[0] + max[0]) / 2 - centre.x, (min[1] + max[1]) / 2 - centre.y, (min[2] + max[2]) / 2 - centre.z);
    };
    baseMask.want(view, [...keys].sort((a, b) => distance(a) - distance(b)));
    if (!baseMask.anyOverBudget && state.message === ZOOM_IN_MESSAGE) state.setMessage(null);
  });
  return null;
};
