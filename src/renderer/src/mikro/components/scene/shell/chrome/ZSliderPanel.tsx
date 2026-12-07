import { useEffect, useMemo } from 'react'
import { Slider as SliderPrimitive } from 'radix-ui'
import { cn } from '@/core/util/utils'
import { useSceneDockOrientation, type SceneDockOrientation } from '../SceneDock'
import { useModeStore } from '../../platform/stores/modeStore'
import { layersPlanKey } from '../../platform/model/layerPlanKey'
import { useSceneStore, useSceneStoreApi } from '../../platform/stores/sceneStore'
import { useViewerStore } from '../../platform/stores/viewerStore'
import { worldViewTriple, type ViewAxes } from '@/core/data/scene/coords/viewAxes'
import { unremapViewPoint } from '../../platform/model/displayRemap'
import {
  buildAffineMatrix,
  getLayerZSize,
  getLayerZStart,
  voxelToPhysicalZ,
  physicalToVoxelZ
} from '../../platform/coords/worldTransform'

/**
 * Follows its dock's orientation, falling back to vertical — the shape it has
 * had since it lived hardcoded on the left edge. Pass `orientation` to override
 * a dock, or to place it outside one.
 */
export const ZSliderPanel = ({
  orientation: orientationProp,
  accent
}: {
  orientation?: SceneDockOrientation
  /** A colour for the axis letter and the filled part: the quad passes the depth axis' own. */
  accent?: string
} = {}) => {
  const dockOrientation = useSceneDockOrientation('vertical')
  const orientation = orientationProp ?? dockOrientation
  const displayMode = useModeStore((s) => s.displayMode)
  const sceneStoreApi = useSceneStoreApi()
  // A SCALAR key, not the array (P9c/P17): the Z math below reads only fields
  // `layerPlanSignature` captures (zAxis, lens shape, affine), so a contrast
  // drag's per-tick layer replacement must not re-render the slider.
  const layersKey = useSceneStore((s) => layersPlanKey(s.layers))
  const layers = useMemo(
    () => sceneStoreApi.getState().layers,
    // The key STANDS FOR the array the getState() read returns.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layersKey, sceneStoreApi]
  )
  // The world axis screen depth is under the view: "z" in XY, "y" in XZ.
  const depthAxis = useSceneStore((s) => worldViewTriple(s.transformContext)[2])
  const currentZ = useViewerStore((s) => s.currentZ)
  // The readout says where the slice physically is: under an axis remap on
  // the depth axis, `currentZ` is the stretched three-space depth.
  const physicalZ = useSceneStore((s) =>
    unremapViewPoint([0, 0, currentZ], s.displayRemap, s.transformContext.viewAxes as ViewAxes | null)[2],
  )
  const setCurrentZ = useViewerStore((s) => s.setCurrentZ)

  // Compute the physical Z range across all layers that have a Z dimension
  const zRange = useMemo(() => {
    let minZ = Infinity
    let maxZ = -Infinity
    let hasZ = false

    for (const layer of layers) {
      const zSize = getLayerZSize(layer)
      if (zSize === null || zSize <= 1) continue
      hasZ = true
      const affine = buildAffineMatrix(layer)
      const first = getLayerZStart(layer)
      const z0 = voxelToPhysicalZ(affine, first)
      const zEnd = voxelToPhysicalZ(affine, first + zSize - 1)
      minZ = Math.min(minZ, Math.min(z0, zEnd))
      maxZ = Math.max(maxZ, Math.max(z0, zEnd))
    }

    if (!hasZ) return null
    return { min: minZ, max: maxZ }
  }, [layers])

  // Snap currentZ into range on first render or when range changes
  useEffect(() => {
    if (!zRange) return
    if (currentZ < zRange.min || currentZ > zRange.max) {
      setCurrentZ(zRange.min)
    }
  }, [zRange, currentZ, setCurrentZ])

  // Compute per-layer voxel Z for display
  const layerSlices = useMemo(() => {
    if (!zRange) return []
    return layers
      .filter((l) => getLayerZSize(l) !== null && (getLayerZSize(l) ?? 0) > 1)
      .map((l) => {
        const affine = buildAffineMatrix(l)
        const count = getLayerZSize(l) ?? 1
        const first = getLayerZStart(l)
        // Counted from the lens' first slice, so the label reads "slice k of this layer".
        const voxelZ = Math.max(0, physicalToVoxelZ(affine, currentZ, first + count - 1) - first)
        return { id: l.id, voxelZ, maxVoxel: count - 1 }
      })
  }, [layers, zRange, currentZ])

  if (displayMode !== '2D' || !zRange) return null

  const { min, max } = zRange
  const range = max - min
  const step = range > 0 ? range / Math.max(...layerSlices.map((s) => s.maxVoxel), 1) : 1

  const vertical = orientation === 'vertical'
  // Layers on one grid read the same slice: say it once.
  const slices = [...new Set(layerSlices.map((ls) => `${ls.voxelZ}/${ls.maxVoxel}`))]

  return (
    // The viewport's glass, as the tool bars wear it: a slim pill on the edge
    // rather than a filled control — it sits over the image all the time.
    <div
      className={cn(
        'pointer-events-auto flex items-center rounded-full border border-foreground/10 bg-background/50 shadow-lg shadow-black/20 backdrop-blur-xl backdrop-brightness-75 backdrop-saturate-150',
        vertical ? 'flex-col gap-1.5 px-1 py-2' : 'flex-row gap-2 px-2.5 py-1'
      )}
    >
      <span
        className="select-none text-[10px] font-semibold tracking-wide text-foreground/80"
        style={accent ? { color: accent } : undefined}
      >
        {(depthAxis ?? 'z').toUpperCase()}
      </span>
      <SliderPrimitive.Root
        orientation={orientation}
        min={min}
        max={max}
        step={step}
        value={[currentZ]}
        onValueChange={([v]) => setCurrentZ(v)}
        aria-label={`${(depthAxis ?? 'z').toUpperCase()} slice`}
        className={cn(
          'group relative flex touch-none select-none items-center',
          // Wider than the hairline it draws: the whole pill's width takes the pointer.
          vertical ? 'h-36 w-4 flex-col' : 'h-4 w-36'
        )}
      >
        <SliderPrimitive.Track
          className={cn('relative grow rounded-full bg-foreground/15', vertical ? 'w-0.5' : 'h-0.5')}
        >
          <SliderPrimitive.Range
            className={cn('absolute rounded-full bg-foreground/50', vertical ? 'w-full' : 'h-full')}
            style={accent ? { backgroundColor: accent, opacity: 0.7 } : undefined}
          />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          className={cn(
            'block rounded-full bg-foreground shadow-sm shadow-black/40 outline-hidden ring-foreground/20 transition-[box-shadow,transform] hover:ring-4 focus-visible:ring-4 group-active:scale-110',
            vertical ? 'h-1.5 w-3' : 'h-3 w-1.5'
          )}
        />
      </SliderPrimitive.Root>
      <div className={cn('flex select-none items-center tabular-nums', vertical ? 'flex-col' : 'flex-row gap-1.5')}>
        {slices.map((slice) => (
          <span key={slice} className="text-[10px] font-medium leading-tight text-foreground/80">
            {slice}
          </span>
        ))}
        <span className="text-[9px] leading-tight text-foreground/45">{physicalZ.toFixed(1)}</span>
      </div>
    </div>
  )
}
