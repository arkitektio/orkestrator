import * as React from "react";
import * as THREE from "three";
import { toMatrix4 } from "@/core/model/affine";
import { type SpaceBodiesQuery, useSetRangeMutation, useSpaceBodiesQuery } from "../../api/graphql";
import { isAffine } from "./stageMath";

type Read = SpaceBodiesQuery["space"]["placements"][number];
export type Reach = NonNullable<Read["agent"]["reach"]>;

/** What an agent says of itself beyond where it was placed: how far it reaches, which slots it moves, and (a movable one) where its body is. */
export type AgentBody = Pick<Read["agent"], "movable" | "body" | "reach"> & {
  range: Read["range"];
  /** The point of its scene blok each slot that moves with it is drawn at, by slot. */
  anchors: ReadonlyMap<string, string>;
};

const anchorsOf = (slots: Read["agent"]["slots"]) => new Map(slots.flatMap(({ id, anchor }) => (anchor ? [[id, anchor] as const] : [])));

/** How often a room with something that drives in it is read again. */
const POLL_MS = 1000;

/** A pose as it is sent: none is the origin, a malformed one null. */
export const matrixOf = (pose: unknown): THREE.Matrix4 | null => {
  if (pose == null) return new THREE.Matrix4();
  return isAffine(pose) ? toMatrix4(pose) : null;
};

/** What the agents of a room say of themselves, by agent, followed while `live`. Empty on an older server. */
export const useBodies = (space: string, live: boolean): ReadonlyMap<string, AgentBody> => {
  const { data, startPolling, stopPolling } = useSpaceBodiesQuery({ variables: { id: space }, fetchPolicy: "cache-and-network" });
  const bodies = React.useMemo(
    () => new Map((data?.space.placements ?? []).map(({ agent, range }) => [agent.id, { movable: agent.movable, body: agent.body, reach: agent.reach, range, anchors: anchorsOf(agent.slots) }] as const)),
    [data],
  );
  const follow = live && [...bodies.values()].some((body) => body.movable);
  React.useEffect(() => {
    if (!follow) return;
    startPolling(POLL_MS);
    return stopPolling;
  }, [follow, startPolling, stopPolling]);
  return bodies;
};

/** Say how far from where it is placed a movable agent may drive: a flat box around it, or (null) what its app declared. */
export const useSetRange = () => {
  const [save] = useSetRangeMutation();
  return React.useCallback(
    async (agent: string, floor: readonly [width: number, depth: number] | null) => {
      await save({ variables: { input: { agent, extent: floor ? [floor[0], 0, floor[1]] : null } } });
    },
    [save],
  );
};
