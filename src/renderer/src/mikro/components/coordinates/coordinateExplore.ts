import { GetCoordinateGraphQuery } from "@/mikro/api/graphql";
import { distancesFrom, Unfolded, WalkState } from "../explore/explore";

export type CoordinateAnswer = GetCoordinateGraphQuery["coordinateGraph"];
type System = CoordinateAnswer["systems"][number];
type Transformation = CoordinateAnswer["transformations"][number];

/** A transformation as an edge of the explored graph: input → output, its true stored direction. */
export type CoordinateEdge = { source: string; target: string; transformation: Transformation };

/**
 * Every space and transformation walked so far, merged across answers: the
 * coordinate graph as the explorable canvas (`explore/`) sees it. Unfolding a
 * space `up` follows what maps into it, `down` where it maps to.
 *
 * Merging keeps the object a space or a transformation first arrived as, so a
 * walk that brings back what is already drawn draws the same picture and the
 * canvas is not laid out again.
 */
export type CoordinateState = {
  root: string;
  rootSystem: CoordinateAnswer["root"];
  nodes: Record<string, System>;
  edges: Record<string, CoordinateEdge>;
  /**
   * The spaces whose every neighbour is loaded. The walk has no fan-out cap,
   * so a space walked one hop is complete; every other space may have more.
   */
  walked: Record<string, true>;
  /** Transformations with no input or no output: nothing to draw them between. */
  broken: Record<string, true>;
};

export const mergeCoordinates = (
  state: CoordinateState | null,
  answer: CoordinateAnswer,
  walked: string[],
): CoordinateState => {
  let changed = state === null;
  const nodes = { ...(state?.nodes ?? {}) };
  for (const system of answer.systems) {
    if (system.id in nodes) continue;
    nodes[system.id] = system;
    changed = true;
  }
  const edges = { ...(state?.edges ?? {}) };
  let broken = state?.broken ?? {};
  for (const transformation of answer.transformations) {
    const input = transformation.input?.id;
    const output = transformation.output?.id;
    if (!input || !output) {
      if (!broken[transformation.id]) {
        broken = { ...broken, [transformation.id]: true };
        changed = true;
      }
      continue;
    }
    if (transformation.id in edges) continue;
    edges[transformation.id] = { source: input, target: output, transformation };
    changed = true;
  }
  let walkedNow = state?.walked ?? {};
  const fresh = walked.filter((key) => !walkedNow[key]);
  if (fresh.length > 0) {
    walkedNow = { ...walkedNow, ...Object.fromEntries(fresh.map((key) => [key, true as const])) };
    changed = true;
  }
  if (state && !changed) return state;
  return {
    root: state?.root ?? answer.root.id,
    rootSystem: state?.rootSystem ?? answer.root,
    nodes,
    edges,
    walked: walkedNow,
    broken,
  };
};

/**
 * The page's first answer, and what of it is drawn unfolded.
 *
 * It was walked `maxDepth` hops (all of it, without one), so every space
 * reached short of the last ring had all its neighbours loaded: those count as
 * walked, and start unfolded, so the canvas opens on exactly the
 * neighbourhood the page asked for. The last ring is where unfolding starts.
 */
export const initialCoordinates = (answer: CoordinateAnswer, maxDepth: number | null | undefined) => {
  const loaded = mergeCoordinates(null, answer, []);
  const distances = distancesFrom(loaded);
  const complete = [...distances]
    .filter(([, distance]) => maxDepth == null || distance < maxDepth)
    .map(([key]) => key);
  const unfolded: Unfolded = Object.fromEntries(complete.map((key) => [key, { up: true, down: true } as const]));
  return { state: mergeCoordinates(loaded, answer, complete), unfolded, complete };
};

export const coordinateWalkState = (state: CoordinateState, key: string): WalkState => (state.walked[key] ? null : "more");

/** The drawn part as the answer shape `buildGraph` draws from. */
export const toCoordinateGraph = (state: CoordinateState): CoordinateAnswer => ({
  root: state.rootSystem,
  systems: Object.values(state.nodes),
  transformations: Object.values(state.edges).map((edge) => edge.transformation),
});
