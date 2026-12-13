import * as THREE from "three";
import { InputPortKind, type InputPortFragment } from "../../../api/graphql";
import { Morphology, perpendicularTo, pointAlong } from "./buildMorphology";

/**
 * Where the model's input ports sit: each on its section (`location`) at its
 * fractional `position`, lifted to the tube hull so it reads on the membrane.
 * Placed against the morphology, real coords or synthetic layout alike.
 */

export const CURRENT_INPUT_COLOR = "rgb(245, 158, 11)";
export const CLAMP_INPUT_COLOR = "rgb(56, 189, 248)";

export type PlacedInput = {
  port: InputPortFragment;
  point: THREE.Vector3;
  color: string;
};

export type InputLayout = {
  inputs: PlacedInput[];
  /** Ports whose `location` matched no section (not placed). */
  unmatched: number;
  /** Marker radius (world units). */
  markerRadius: number;
  hasData: boolean;
};

const EMPTY: InputLayout = { inputs: [], unmatched: 0, markerRadius: 1.5, hasData: false };

export const buildInputLayout = (
  ports: readonly InputPortFragment[],
  morphology: Morphology,
): InputLayout => {
  if (ports.length === 0) return EMPTY;

  // Sized to the arbor, so a marker reads at any model scale.
  const centroid = new THREE.Vector3();
  let n = 0;
  for (const section of morphology.sections) {
    for (const point of section.points) centroid.add(point);
    n += section.points.length;
  }
  if (n > 0) centroid.multiplyScalar(1 / n);
  let arborRadius = 0;
  for (const section of morphology.sections) {
    for (const point of section.points) arborRadius = Math.max(arborRadius, point.distanceTo(centroid));
  }
  const markerRadius = Math.max(arborRadius * 0.012, 1.5);

  const inputs: PlacedInput[] = [];
  let unmatched = 0;
  for (const port of ports) {
    const section = morphology.byId.get(port.location);
    if (!section) {
      unmatched += 1;
      continue;
    }
    // A per-port angle spreads co-located ports around the circumference.
    const { point: onAxis, tangent, segment } = pointAlong(section, port.position);
    const hull = (section.radii[segment] + section.radii[segment + 1]) / 2;
    const perp = perpendicularTo(tangent);
    const seed = port.id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    perp.applyAxisAngle(tangent, (seed % 360) * (Math.PI / 180));
    inputs.push({
      port,
      point: onAxis.add(perp.multiplyScalar(hull + markerRadius)),
      color: port.kind === InputPortKind.VoltageClamp ? CLAMP_INPUT_COLOR : CURRENT_INPUT_COLOR,
    });
  }

  return { inputs, unmatched, markerRadius, hasData: inputs.length > 0 };
};
