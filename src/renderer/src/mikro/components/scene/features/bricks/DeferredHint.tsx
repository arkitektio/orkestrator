import { useBrickStore } from "./store/brickSlice";

/**
 * "Zoom in to load", while any layer on screen is deferred: too many pools in
 * view for their floors to fit the GPU budget (`admitPools`), so the smallest
 * on screen show only their outline (`DeferredPlaceholders`). One chip for
 * the scene, not one per well. Routine state, so a chip, not a toast.
 */
export const DeferredHint = () => {
  const count = useBrickStore((s) => s.deferredLayers.length);
  if (count === 0) return null;
  return (
    <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2 rounded-md bg-background/60 px-2 py-1 text-[10px] text-foreground/80 backdrop-blur-sm">
      {count === 1 ? "1 layer is" : `${count} layers are`} too small here to load · zoom in to
      load {count === 1 ? "it" : "them"}
    </div>
  );
};
