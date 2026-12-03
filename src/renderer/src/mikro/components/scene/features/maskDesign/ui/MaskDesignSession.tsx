import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";

import { useModeStore } from "../../../platform/stores/modeStore";
import { useSceneStore, useSceneStoreApi } from "../../../platform/stores/sceneStore";
import { useViewerStore } from "../../../platform/stores/viewerStore";
import { chunkStrides, parseChunkKey } from "../grid/chunks";
import { colorizePlane } from "../render/draftColors";
import { DRAFT_RENDER_ORDER } from "../render/renderOrder";
import { DRAFT_TILE, chunksOnPlane, type MaskEditor, type MaskPlane } from "../session/maskEditor";
import { ZOOM_IN_MESSAGE, viewRect } from "../session/viewRect";
import {
  latticeZOf,
  planeFrame,
  planeFrameKey,
  planeOnSlice,
  samePlane,
  type PlaneFrame,
} from "../session/planeMapping";
import { useMaskDesignStore, useMaskDesignStoreApi, type MaskSession } from "../store/maskDesignStore";
import { MaskCapture } from "./MaskCapture";

/**
 * The mask session in the flat view: the draft (one textured quad per touched
 * chunk on the current plane, coloured as the label layer will colour it) and
 * the capture plane the held tools draw through. 2D only — mounted by
 * `shell/TwoDScene.tsx`, and only while a mask session is open.
 */
export const MaskDesignSession = () => {
  const session = useMaskDesignStore((s) => s.session);
  const target = useModeStore((s) => s.designTarget);
  if (!session || target !== "mask") return null;
  return <MaskPlaneSession session={session} />;
};

const MaskPlaneSession = ({ session }: { session: MaskSession }) => {
  const sceneApi = useSceneStoreApi();
  const dimSelections = useViewerStore((s) => s.dimSelections);
  const currentZ = useViewerStore((s) => s.currentZ);
  const interactionMode = useModeStore((s) => s.interactionMode);
  const committing = useMaskDesignStore((s) => s.committing);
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
  const plane = useMemo(() => (frame ? planeOnSlice(frame, currentZ) : null), [frame, currentZ]);
  if (!frame) return null;
  return (
    <>
      {plane && <DraftMaskOverlay frame={frame} plane={plane} />}
      {plane && session.base && <BaseViewportLoader frame={frame} plane={plane} />}
      {interactionMode === "DESIGN" && !committing && <MaskCapture frame={frame} session={session} />}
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
 * Queued chunks the view has left are dropped. Zoomed out past
 * `VIEW_BUDGET_BYTES` nothing new is asked for, and the toolbar says why.
 */
const BaseViewportLoader = ({ frame, plane }: { frame: PlaneFrame; plane: MaskPlane }) => {
  const baseMask = useMaskDesignStore((s) => s.baseMask);
  const editor = useMaskDesignStore((s) => s.editor);
  const maskApi = useMaskDesignStoreApi();
  const last = useRef({ at: 0, key: "" });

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
      if (state.message !== ZOOM_IN_MESSAGE) state.setMessage(ZOOM_IN_MESSAGE);
      return;
    }
    if (state.message === ZOOM_IN_MESSAGE) state.setMessage(null);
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
    const wanted = new Set(keys);
    baseMask.forgetQueued((chunk) => wanted.has(chunk));
    baseMask.request([...keys].sort((a, b) => distance(a) - distance(b)));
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
      const version = editor.versionOf(chunk, tx, ty);
      const tile = tiles.current.get(key);
      if (tile && tile.version === version && tile.frame === frame && samePlane(tile.plane, plane)) continue;
      const next = drawTile(editor, frame, plane, chunk, tx, ty, tile);
      if (!next) continue;
      next.mesh.material.opacity = opacity;
      if (!tile) group.add(next.mesh);
      tiles.current.set(key, { ...next, version });
    }
    invalidate();
  }, [editor, revision, plane, frame, opacity, invalidate]);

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

const scratchMatrix = new THREE.Matrix4();

/** (Re)draw one `DRAFT_TILE` of a chunk's slice of the plane into its quad. */
const drawTile = (
  editor: MaskEditor,
  frame: PlaneFrame,
  plane: MaskPlane,
  key: string,
  tx: number,
  ty: number,
  tile: Tile | undefined,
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
  let base = 0;
  plane.fixed.forEach((value, axis) => {
    if (axis === xAxis || axis === yAxis) return;
    base += (value - coord[axis] * chunks[axis]) * strides[axis];
  });
  const sx = strides[xAxis];
  const sy = strides[yAxis];
  // Through the session's id map: a merged object draws as its target, a deleted one not at all.
  const read = (i: number, j: number) => editor.mapId(buffer[base + (inX + i) * sx + (inY + j) * sy]);

  let texture = tile?.texture;
  if (texture && texture.image.width === width && texture.image.height === height) {
    colorizePlane(read, width, height, 1, texture.image.data as Uint8Array);
  } else {
    texture?.dispose();
    texture = new THREE.DataTexture(colorizePlane(read, width, height, 1), width, height, THREE.RGBAFormat);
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
  mesh.matrix
    .copy(frame.latticeToWorld)
    .multiply(scratchMatrix.makeTranslation(originX + width / 2, originY + height / 2, latticeZOf(frame, plane)))
    .multiply(scratchMatrix.makeScale(width, height, 1));
  mesh.matrixWorldNeedsUpdate = true;
  return { mesh, texture, plane, frame };
};
