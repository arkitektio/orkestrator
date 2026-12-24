import { CtSchematic } from "@/core/data/scene/metadata/schematics/CtSchematic";
import { EmSchematic } from "@/core/data/scene/metadata/schematics/EmSchematic";
import { MrSchematic } from "@/core/data/scene/metadata/schematics/MrSchematic";
import { ProbeSchematic } from "@/core/data/scene/metadata/schematics/ProbeSchematic";
import { RigSchematic } from "@/core/data/scene/metadata/schematics/RigSchematic";
import { LightPathSpoke } from "../lightpath/LightPathSpoke";
import type { Drawing } from "./recordedDrawing";

/** What a dataset was recorded with, drawn as it was set at one position. */
export const RecordedDrawing = ({ drawing, title }: { drawing: Drawing; title?: string }) => {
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
