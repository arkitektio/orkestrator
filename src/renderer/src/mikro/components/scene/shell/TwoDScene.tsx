import { BrushStrokeSession } from "../features/annotations/enhancers/paths/brushSkeleton/BrushStrokeSession";
import { ScenePlane } from "./ScenePlane";
import { SceneProbedPoint2D } from "./SceneProbedPoint2D";
import { SceneProbePoints } from "../features/probe/SceneProbePoints";
import { RectangleDrawer } from "../features/annotations/RectangleDrawer";
import { RoiDrawer } from "../features/annotations/RoiDrawer";
import { MaskDesignSession } from "../features/maskDesign/ui/MaskDesignSession";

export const TwoDScene = () => {
  return (
    <>
      <ScenePlane />
      <SceneProbedPoint2D />
      <SceneProbePoints flat />
      <RectangleDrawer />
      <RoiDrawer />
      {/* The design tools' click gestures land on the 2D plane too (label lift); the session runs their extraction. */}
      <BrushStrokeSession />
      {/* The mask designer: the draft and its tools' capture, flat view only. */}
      <MaskDesignSession />
    </>
  );
};
