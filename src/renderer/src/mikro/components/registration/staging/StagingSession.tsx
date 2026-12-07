import { useEffect } from "react";
import { useLayerWorldBoxGetter, useSceneHostLayers } from "../../scene/sceneHost";
import { boxCenter, fitDelta, type Box } from "../math/fit";
import { useRegistrationApi } from "../store/context";
import { stagingSideOf } from "./stagingScene";

/** The session's edge does not exist: it is what Create would write. */
export const DRAFT_EDGE_ID = "draft";

const apart = (a: Box, b: Box): boolean =>
  [0, 1, 2].some((axis) => a.max[axis] < b.min[axis] || b.max[axis] < a.min[axis]);

/**
 * The staging session itself: everything of the moving system moves as one,
 * from the moment the picture has its layers until the page is left. There is
 * no edge under it and nothing to reconcile with — `SessionWatcher`'s job on
 * the scene page — so this only begins it and follows which layers exist.
 *
 * A coarse start is applied once when the two sides do not even overlap (a
 * pixel grid drawn in a µm world is hundreds of times too large and somewhere
 * else): the moving side is brought onto the fixed one's extent, as one
 * undoable step. It is where the hand starts, not a registration.
 */
export const StagingSession = () => {
  const api = useRegistrationApi();
  const layers = useSceneHostLayers();
  const getBox = useLayerWorldBoxGetter();

  useEffect(() => {
    const placed = layers.filter((layer) => layer.placeable);
    const moving = placed.filter((layer) => stagingSideOf(layer.id) === "moving").map((layer) => layer.id);
    const fixed = placed.filter((layer) => stagingSideOf(layer.id) === "fixed").map((layer) => layer.id);
    const state = api.getState();
    if (!moving.length) {
      if (state.session) state.end();
      return;
    }
    if (state.session) {
      if (state.session.memberLayerIds.join(",") !== moving.join(",")) state.setMembers(moving);
      return;
    }
    const box = getBox(moving);
    state.begin(
      { edgeId: DRAFT_EDGE_ID, edgeVersion: null, inverted: false, movingLayerId: moving[0], memberLayerIds: moving },
      { pivot: box ? boxCenter(box) : [0, 0, 0], baseBox: box, fixedLayerId: fixed[0] ?? null },
    );
    const reference = getBox(fixed);
    if (box && reference && apart(box, reference)) {
      api.getState().applyStep(fitDelta(box, reference, api.getState().constraint));
    }
  }, [api, layers, getBox]);

  // Leaving the page ends the session: the next pair starts from nothing.
  useEffect(() => () => api.getState().end(), [api]);

  return null;
};
