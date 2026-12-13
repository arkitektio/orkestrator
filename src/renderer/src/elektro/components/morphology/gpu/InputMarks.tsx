import { Html, useCursor } from "@react-three/drei";
import { type ThreeEvent, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { MeshStandardNodeMaterial } from "three/webgpu";
import { InputPortKind } from "../../../api/graphql";
import { type InputLayout, type PlacedInput } from "../model/inputLayout";
import { useMorphologyStore } from "../stores/morphologyStore";
import { INSTANCE_UPLOAD_FRAMES } from "./instanceUpload";

/**
 * The model's input ports in the canvas, instanced (one draw, colour per
 * port), with a hover card. Shared by the viewer and the editor.
 */

const GEOMETRY = new THREE.OctahedronGeometry(1.6, 0);

const TipRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex items-baseline justify-between gap-3">
    <span className="text-foreground/50">{label}</span>
    <span className="font-mono text-foreground/90">{value}</span>
  </div>
);

const InputTooltip = ({ hovered }: { hovered: PlacedInput }) => {
  const { port } = hovered;
  return (
    <Html position={hovered.point.toArray()} center>
      <div className="pointer-events-none -translate-y-3 rounded-md border border-foreground/10 bg-background/80 px-2 py-1.5 text-xs text-foreground shadow-xl backdrop-blur-md">
        <div className="mb-1 flex items-center gap-2">
          <span className="font-mono font-semibold tracking-tight">{port.id}</span>
          <span className="rounded-full bg-foreground/10 px-1.5 py-0.5 text-[0.5625rem] uppercase tracking-widest text-foreground/60">
            {port.kind === InputPortKind.VoltageClamp ? "voltage clamp" : "current"}
          </span>
        </div>
        <div className="space-y-0.5">
          <TipRow label="cell" value={port.cell} />
          <TipRow label="on" value={`${port.location}(${port.position})`} />
        </div>
      </div>
    </Html>
  );
};

export const InputMarks = ({ layout }: { layout: InputLayout }) => {
  const visible = useMorphologyStore((s) => s.inputs.visible);
  const invalidate = useThree((s) => s.invalidate);
  const [hoveredRaw, setHovered] = useState<PlacedInput | null>(null);
  // A hidden layer can't stay hovered.
  const hovered = visible ? hoveredRaw : null;
  useCursor(Boolean(hovered));
  const items = layout.inputs;

  const mesh = useMemo(() => {
    const material = new MeshStandardNodeMaterial({ roughness: 0.35 });
    const instanced = new THREE.InstancedMesh(GEOMETRY, material, Math.max(1, items.length));
    instanced.count = items.length;
    instanced.frustumCulled = false;
    return instanced;
  }, [items.length]);

  useEffect(
    () => () => {
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    },
    [mesh],
  );

  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    const r = layout.markerRadius;
    items.forEach((item, i) => {
      matrix.makeScale(r, r, r).setPosition(item.point);
      mesh.setMatrixAt(i, matrix);
      // Lifted, so markers read against lit tubes.
      mesh.setColorAt(i, color.setStyle(item.color).multiplyScalar(1.25));
    });
    if (items.length === 0) mesh.setColorAt(0, color.set(0, 0, 0));
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate(INSTANCE_UPLOAD_FRAMES);
  }, [mesh, items, layout.markerRadius, invalidate]);

  if (!visible || !layout.hasData) return null;

  return (
    <group>
      <primitive
        object={mesh}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          setHovered(e.instanceId != null ? (items[e.instanceId] ?? null) : null);
        }}
        onPointerOut={() => setHovered(null)}
      />
      {hovered && <InputTooltip hovered={hovered} />}
    </group>
  );
};
