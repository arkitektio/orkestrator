import { useBrickStore } from "../../features/bricks/store/brickSlice";

/**
 * Strip under a layer's card while it is deferred: on screen, but with too
 * many layers in view for all of them to load (`admitPools`), and smaller on
 * screen than the ones that did. It loads when a zoom leaves room.
 */
export const DeferredNotice = ({ layerId }: { layerId: string }) => {
  const deferred = useBrickStore((s) => s.deferredLayers.includes(layerId));
  if (!deferred) return null;
  return (
    <div
      className="flex items-center gap-2 border-t border-border/50 bg-muted/40 px-2 py-1 text-[10px] text-muted-foreground"
      title="Every layer in view keeps at least its coarsest level on the GPU. With this many in view those don't all fit the GPU budget, so the ones smallest on screen wait. Zoom in, or focus this layer, to load it."
    >
      <span className="min-w-0 flex-1 truncate">Not loaded: too small here · zoom in</span>
    </div>
  );
};
