import { CtSchematic } from "@/core/data/scene/metadata/schematics/CtSchematic";
import { EmSchematic } from "@/core/data/scene/metadata/schematics/EmSchematic";
import { MrSchematic } from "@/core/data/scene/metadata/schematics/MrSchematic";
import { ProbeSchematic } from "@/core/data/scene/metadata/schematics/ProbeSchematic";
import { RigSchematic } from "@/core/data/scene/metadata/schematics/RigSchematic";
import { LightPathSpoke } from "../lightpath/LightPathSpoke";
import { cn } from "@/core/util/utils";
import type { Drawing } from "./drawingAt";

const One = ({ drawing, title }: { drawing: Drawing; title?: string }) => {
  switch (drawing.kind) {
    case "light":
      return <LightPathSpoke path={drawing.path} title={title} />;
    case "mr":
      return <MrSchematic state={drawing.state} parts={drawing.parts} />;
    case "em":
      return <EmSchematic state={drawing.state} />;
    case "ct":
      return <CtSchematic state={drawing.state} parts={drawing.parts} />;
    case "probe":
      return <ProbeSchematic state={drawing.state} parts={drawing.parts} />;
    case "rig":
      return <RigSchematic state={drawing.state} parts={drawing.parts} />;
  }
};

const MACHINE: Record<Drawing["kind"], string> = {
  light: "Light path",
  mr: "MR scanner",
  em: "Electron microscope",
  ct: "CT scanner",
  rig: "Patch clamp",
  probe: "Probe",
};

/**
 * What a dataset was recorded with, drawn as it was set at one position. An
 * instrument that is several machines has them next to each other, those that
 * did nothing for this fainter.
 */
export const RecordedDrawings = ({ drawings, title }: { drawings: readonly Drawing[]; title?: string }) => {
  if (drawings.length < 2 && !drawings[0]?.idle) return drawings.map((one) => <One key={one.kind} drawing={one} title={title} />);
  return (
    <div className="flex w-full flex-wrap gap-2">
      {drawings.map((one) => (
        <div key={one.kind} className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
          <span className="text-foreground/60">
            {MACHINE[one.kind]}
            {one.idle && " · not used for this"}
          </span>
          <div className={cn(one.idle && "opacity-40")}>
            <One drawing={one} title={title} />
          </div>
        </div>
      ))}
    </div>
  );
};
