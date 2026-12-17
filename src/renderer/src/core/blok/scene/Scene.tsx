import * as React from 'react';
import * as THREE from 'three';
import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {OrbitControls} from '@react-three/drei';
import {Anchor, Crosshair, GripVertical, Grid3x3, Pin, RotateCw, Scan, Settings2, X} from 'lucide-react';
import {NAVIGATE_BUTTONS_3D} from '@/core/data/scene/camera/navigateButtons';
import {attachScrollNavigation} from '@/core/data/scene/camera/scrollNavigation';
import {useSettings} from '@/core/settings/store/SettingsContext';
import {VIEW_DIRECTIONS, VIEW_LABELS} from '@/core/data/scene/camera/viewPresets';
import {Button} from '@/core/ui/button';
import {ButtonGroup} from '@/core/ui/button-group';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/core/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/core/ui/popover';
import {cn} from '@/core/util/utils';
import {Switch} from '@/core/ui/switch';
import {
  BlokNodeErrorSurface,
  useBlok,
  useValue,
  type BlokNodeErrorProps,
  type BlokRender,
  type BlokRenderArgs,
} from '@arkitektio/bsx/runtime';
import {sceneSchema, type sceneContracts} from '@arkitektio/bsx/catalogs/parts/scene';
import {
  createSceneStore,
  SceneStoreProvider,
  useSceneNotice,
  useSceneState,
  useSceneStoreApi,
  type SceneOverlay,
  type SceneView,
} from '@arkitektio/bsx/renderer/bloks/scene/context';
import {BlokSceneEmbedProvider, useBlokSceneControls, useBlokSceneEmbedded} from '@arkitektio/bsx/renderer/bloks/scene/host';
import { useKeepTabLive } from '@arkitektio/bsx/platform';
import {useTabVisible} from '@/core/tabs/TabVisibilityContext';
import {usePersistedComponentState} from '@arkitektio/bsx/renderer/persist';
import {useBlokReady, useBlokSnapshotMode} from '@arkitektio/bsx/preview/snapshotMode';
import {createWebGPURendererFactory} from '@/core/data/scene/gpu/createWebGPURenderer';
import {
  MountReferencesProvider,
  MountRegistryProvider,
  useMountDebugOpen,
  useMountRegistry,
  useMounts,
} from '@/core/blok/mount/MountGroup';
import {useDebugMode} from '@/core/debug/DebugContext';
import {createMountRegistry, mountsWorldBox} from '@/core/blok/mount/registry';

/**
 * The app's own 3D surface for scene bloks: canvas, camera, ground, the cards
 * laid over the view and the view controls. It began as the package's and is
 * the app's from here on (`./index.ts`); the look follows the theme tokens, so
 * it reads on the page's background and in a `dark` canvas scope alike.
 */

/** The height a scene takes where the element it is in has none to fit. */
const FALLBACK_HEIGHT = '24rem';

const bounds = new THREE.Box3();
const sphere = new THREE.Sphere();

/**
 * Points the camera at what is in the scene.
 *
 * A view is a direction; how far back the camera stands follows from the size
 * of the models, so a 5 cm stage and a 2 m robot both fill the view. The scene
 * is framed when a view is asked for, and once when its first model arrives —
 * not on every change, which would take the camera out of the viewer's hands.
 */
/** Where the viewer left the camera: what a `persist` scene keeps by its id. */
export type ScenePose = {position: [number, number, number]; target: [number, number, number]; grid: boolean};

const isTriple = (value: unknown): value is [number, number, number] =>
  Array.isArray(value) && value.length === 3 && value.every(item => typeof item === 'number' && Number.isFinite(item));

export const isScenePose = (value: unknown): value is ScenePose =>
  typeof value === 'object' &&
  value !== null &&
  isTriple((value as ScenePose).position) &&
  isTriple((value as ScenePose).target) &&
  typeof (value as ScenePose).grid === 'boolean';

const CameraRig = ({pose}: {pose?: ScenePose | null}) => {
  const store = useSceneStoreApi();
  const view = useSceneState(state => state.view);
  const placed = useSceneState(state => state.placed);
  // Read when a view is framed, not subscribed to: framing moves the camera.
  const three = useThree(state => state.get);
  const ready = useThree(state => state.controls !== null);

  const frame = React.useCallback(
    (name: SceneView) => {
      const camera = three().camera;
      const controls = three().controls as unknown as {target: THREE.Vector3; update: () => void} | null;
      if (!ready || !controls) return;
      bounds.makeEmpty();
      store.getState().placed.forEach(object => {
        // A model that was just placed has not been through a frame yet.
        object.updateWorldMatrix(true, true);
        bounds.expandByObject(object);
      });
      if (bounds.isEmpty()) bounds.set(new THREE.Vector3(-0.15, 0, -0.15), new THREE.Vector3(0.15, 0.3, 0.15));
      bounds.getBoundingSphere(sphere);
      const fov = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180;
      // No floor at a centimetre: a microscope's tiles are a fraction of a millimetre across.
      const distance = (Math.max(sphere.radius, 1e-9) / Math.sin(fov / 2)) * 1.15;
      const direction = new THREE.Vector3(...VIEW_DIRECTIONS[name]).normalize();
      controls.target.copy(sphere.center);
      camera.position.copy(sphere.center).addScaledVector(direction, distance);
      camera.near = distance / 200;
      camera.far = distance * 200;
      camera.updateProjectionMatrix();
      controls.update();
    },
    [ready, store, three],
  );

  // A kept pose stands until the viewer asks for a view: it is where they left the camera.
  const restore = React.useCallback(() => {
    const controls = three().controls as unknown as {target: THREE.Vector3; update: () => void} | null;
    if (!ready || !controls || !pose) return false;
    const camera = three().camera;
    controls.target.set(...pose.target);
    camera.position.set(...pose.position);
    const distance = camera.position.distanceTo(controls.target);
    // A mount of a microscope is micrometres across: no floor at a millimetre.
    camera.near = Math.max(distance / 200, 1e-9);
    camera.far = distance * 200;
    camera.updateProjectionMatrix();
    controls.update();
    return true;
  }, [pose, ready, three]);

  // The clip planes follow the orbit: zoomed in a thousandfold from where a view was
  // framed, a near plane left at the framing's distance would cut away what is looked at.
  const controls = useThree(state => state.controls) as unknown as
    | (THREE.EventDispatcher<{change: object}> & {target: THREE.Vector3})
    | null;
  React.useEffect(() => {
    if (!controls) return;
    const follow = () => {
      const camera = three().camera as THREE.PerspectiveCamera;
      const distance = camera.position.distanceTo(controls.target);
      if (!(distance > 0)) return;
      const near = Math.max(distance / 200, 1e-9);
      // Only on a real change of scale: a pan or a turn leaves the planes be.
      if (Math.abs(Math.log(near / camera.near)) < 0.2) return;
      camera.near = near;
      camera.far = distance * 200;
      camera.updateProjectionMatrix();
    };
    controls.addEventListener('change', follow);
    return () => controls.removeEventListener('change', follow);
  }, [controls, three]);

  React.useEffect(() => {
    if (view.serial === 0 && restore()) return;
    frame(view.name);
  }, [frame, restore, view]);

  // Centre on the mounts: look at them from where the viewer looks now, as far
  // back as frames them. A mount with no size yet (nothing drawn, nothing
  // declared) is turned to without a change of distance.
  const registry = useMountRegistry();
  React.useEffect(() => {
    if (!registry) return;
    return registry.onCenterRequest(which => {
      const camera = three().camera as THREE.PerspectiveCamera;
      const controls = three().controls as unknown as {target: THREE.Vector3; update: () => void} | null;
      if (!ready || !controls) return;
      const entries = registry.list().filter(entry => which === null || which.includes(entry.id));
      if (entries.length === 0) return;
      const {extent, origins} = mountsWorldBox(entries);
      (extent ?? origins).getBoundingSphere(sphere);
      const direction = camera.position.clone().sub(controls.target);
      const current = direction.length();
      if (!(current > 0)) direction.set(...VIEW_DIRECTIONS[store.getState().view.name]);
      direction.normalize();
      const fov = (camera.fov * Math.PI) / 180;
      const distance =
        extent && sphere.radius > 0 ? (sphere.radius / Math.sin(fov / 2)) * 1.15 : current > 0 ? current : 1;
      controls.target.copy(sphere.center);
      camera.position.copy(sphere.center).addScaledVector(direction, distance);
      camera.near = Math.max(distance / 200, 1e-9);
      camera.far = distance * 200;
      camera.updateProjectionMatrix();
      controls.update();
    });
  }, [ready, registry, store, three]);

  const framedFor = React.useRef(0);
  React.useEffect(() => {
    if (placed.size > framedFor.current && !(pose && store.getState().view.serial === 0)) frame(store.getState().view.name);
    framedFor.current = placed.size;
  }, [frame, placed, pose, store]);

  return null;
};

/**
 * Left-drag moves the view and shift turns it, as in every other viewer here:
 * a click on a part must not start an orbit.
 */
const SceneOrbitControls = () => (
  <OrbitControls
    makeDefault
    enableDamping
    mouseButtons={NAVIGATE_BUTTONS_3D}
    autoRotate={useSceneState(state => state.settings.autoRotate)}
    autoRotateSpeed={0.8}
  />
);

/**
 * The trackpad, as in mikro's scene and the room stage: a two-finger swipe
 * turns the view around what it looks at, a pinch zooms, a mouse wheel zooms
 * as the controls always did (`sceneScrollGesture` in Settings says which is
 * which). Only where the scene has its controls: over a thumbnail or a preview
 * the swipe keeps scrolling the page.
 */
const ScrollNavigation = () => {
  const camera = useThree(state => state.camera);
  const controls = useThree(state => state.controls);
  const gl = useThree(state => state.gl);
  const invalidate = useThree(state => state.invalidate);
  const setting = useSettings().settings.sceneScrollGesture;
  React.useEffect(
    () => attachScrollNavigation({element: gl.domElement, camera, controls, setting, orbits: () => true, onMove: invalidate}),
    [camera, controls, gl, invalidate, setting],
  );
  return null;
};

/** Inside the canvas an error cannot be a card; it is reported beside the scene. */
const SceneErrorSurface = ({componentId, title, detail}: BlokNodeErrorProps) => {
  useSceneNotice(title, detail ? `${detail} (${componentId})` : componentId);
  return null;
};

const projected = new THREE.Vector3();

/** Room kept between a card and the edge of the view, and between a card and what it points at. */
const CARD_INSET = 8;
const CARD_GAP = 12;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

/**
 * A popout card as the frame loop moves it: its element, where the viewer
 * dragged it (null while it rides its anchor), and the leader drawn from it to
 * the anchor once it was dragged away.
 */
type CardHandle = {
  element: HTMLDivElement | null;
  detached: {x: number; y: number} | null;
  leader: SVGLineElement | null;
  dot: SVGCircleElement | null;
};

type CardHandles = React.RefObject<Map<string, CardHandle>>;

/**
 * Keeps every popout on its anchor, once per frame, without a React render.
 *
 * A card rides above the spot it points at, kept inside the view and flipped
 * below when there is no room above. A card the viewer dragged away stays
 * where it was dropped, and a leader line runs from it to the spot.
 */
const OverlayTracker = ({cards}: {cards: CardHandles}) => {
  const store = useSceneStoreApi();
  const {camera, size} = useThree();
  useFrame(() => {
    store.getState().overlays.forEach(overlay => {
      const handle = cards.current?.get(overlay.id);
      const element = handle?.element;
      if (!handle || !element || overlay.mode !== 'popout') return;
      const anchor = overlay.anchor();
      if (!anchor) {
        element.style.display = 'none';
        return;
      }
      if (overlay.point) projected.copy(overlay.point).applyMatrix4(anchor.matrixWorld);
      else anchor.getWorldPosition(projected);
      projected.project(camera);
      const behind = projected.z > 1;
      const x = (projected.x * 0.5 + 0.5) * size.width;
      const y = (-projected.y * 0.5 + 0.5) * size.height;
      const width = element.offsetWidth;
      const height = element.offsetHeight;

      if (handle.detached) {
        const left = clamp(handle.detached.x, 0, size.width - width);
        const top = clamp(handle.detached.y, 0, size.height - height);
        element.style.display = '';
        element.style.transform = `translate(${left}px, ${top}px)`;
        const leader = handle.leader;
        const dot = handle.dot;
        if (leader && dot) {
          leader.style.display = behind ? 'none' : '';
          dot.style.display = behind ? 'none' : '';
          // To the nearest point of the card's edge.
          leader.setAttribute('x1', String(x));
          leader.setAttribute('y1', String(y));
          leader.setAttribute('x2', String(clamp(x, left, left + width)));
          leader.setAttribute('y2', String(clamp(y, top, top + height)));
          dot.setAttribute('cx', String(x));
          dot.setAttribute('cy', String(y));
        }
        return;
      }

      element.style.display = behind ? 'none' : '';
      if (handle.leader) handle.leader.style.display = 'none';
      if (handle.dot) handle.dot.style.display = 'none';
      const above = y - height - CARD_GAP;
      const top = above >= CARD_INSET ? above : y + CARD_GAP;
      const left = clamp(x - width / 2, CARD_INSET, size.width - width - CARD_INSET);
      element.style.transform = `translate(${left}px, ${clamp(top, CARD_INSET, size.height - height - CARD_INSET)}px)`;
    });
  });
  return null;
};

/** How far (px) the header must be dragged before the card leaves its anchor. */
const DRAG_SLOP_PX = 3;
/** The smallest a card can be resized to. */
const MIN_CARD = {width: 208, height: 96};

/** What a card shows, as a shadcn popover does: a header (title, description, buttons), then its content. */
const CardBody = ({
  overlay,
  handle,
  detached,
  onAttach,
}: {
  overlay: SceneOverlay;
  /** Where the header starts a drag; a panel has none. */
  handle?: (event: React.PointerEvent<HTMLDivElement>) => void;
  detached?: boolean;
  onAttach?: () => void;
}) => {
  const store = useSceneStoreApi();
  const pinned = useSceneState(state => state.pinned.has(overlay.id));
  const header = handle || overlay.title || overlay.dismissable;
  return (
    <>
      {header ? (
        <div
          className={cn(
            'flex items-start gap-1.5',
            handle && 'cursor-grab touch-none select-none active:cursor-grabbing',
          )}
          onPointerDown={handle}
          title={handle ? 'Drag to move the card aside' : undefined}
        >
          {handle ? <GripVertical aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/60" /> : null}
          <PopoverHeader className="min-w-0 flex-1">
            {overlay.title ? <PopoverTitle className="truncate">{overlay.title}</PopoverTitle> : null}
            {overlay.description ? <PopoverDescription>{overlay.description}</PopoverDescription> : null}
          </PopoverHeader>
          <div className="-mr-1 -mt-1 flex shrink-0 items-center">
            {detached && onAttach ? (
              <Button variant="ghost" size="icon-xs" aria-label="Back to the part" title="Back to the part" onClick={onAttach}>
                <Anchor />
              </Button>
            ) : null}
            {overlay.dismissable ? (
              <>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={pinned ? 'Unpin' : 'Pin'}
                  aria-pressed={pinned}
                  title={pinned ? 'Unpin: a click elsewhere closes it' : 'Pin: keep it open'}
                  className={pinned ? 'text-foreground' : 'text-muted-foreground'}
                  onClick={() => store.getState().togglePinned(overlay.id)}
                >
                  <Pin className={pinned ? 'fill-current' : undefined} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Close"
                  className="text-muted-foreground"
                  onClick={() => overlay.onDismiss?.()}
                >
                  <X />
                </Button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-auto">{overlay.content}</div>
    </>
  );
};

const CARD_CLASS =
  'flex flex-col gap-2 rounded-lg bg-popover p-2.5 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10';

/** Escape closes a card that a click elsewhere would close. */
const closeOnEscape = (overlay: SceneOverlay) => (event: React.KeyboardEvent) => {
  if (event.key !== 'Escape' || !overlay.dismissable) return;
  event.stopPropagation();
  overlay.onDismiss?.();
};

/** A card on its anchor in the 3D view; dragged by its header, it stays where it is dropped. */
const PopoutCard = ({overlay, cards}: {overlay: SceneOverlay; cards: CardHandles}) => {
  const store = useSceneStoreApi();
  const handle = React.useMemo<CardHandle>(() => ({element: null, detached: null, leader: null, dot: null}), []);
  const [detached, setDetached] = React.useState(false);
  // What the viewer resized the card to; null while it fits its content.
  const [size, setSize] = React.useState<{width: number; height: number} | null>(null);
  const body = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const all = cards.current;
    all?.set(overlay.id, handle);
    return () => {
      if (all?.get(overlay.id) === handle) all.delete(overlay.id);
    };
  }, [cards, handle, overlay.id]);

  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const element = handle.element;
    const frame = element?.offsetParent;
    if (event.button !== 0 || !element || !frame || (event.target as Element).closest('button')) return;
    event.preventDefault();
    const card = element.getBoundingClientRect();
    const bounds = frame.getBoundingClientRect();
    const from = handle.detached ?? {x: card.left - bounds.left, y: card.top - bounds.top};
    const origin = {x: event.clientX, y: event.clientY};
    let moved = false;
    const move = (pointer: PointerEvent) => {
      const dx = pointer.clientX - origin.x;
      const dy = pointer.clientY - origin.y;
      if (!moved && Math.hypot(dx, dy) < DRAG_SLOP_PX) return;
      moved = true;
      handle.detached = {
        x: clamp(from.x + dx, 0, bounds.width - card.width),
        y: clamp(from.y + dy, 0, bounds.height - card.height),
      };
      element.style.transform = `translate(${handle.detached.x}px, ${handle.detached.y}px)`;
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (!moved) return;
      setDetached(true);
      keep();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  /** A card the viewer worked on (moved, resized) is one to keep: a click on the scene leaves it open. */
  const keep = () => {
    if (overlay.dismissable && !store.getState().pinned.has(overlay.id)) store.getState().togglePinned(overlay.id);
  };

  /** Resizes from the bottom-right corner, up to the edges of the view. */
  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    const card = body.current;
    const frame = handle.element?.offsetParent;
    if (event.button !== 0 || !card || !frame) return;
    event.preventDefault();
    event.stopPropagation();
    const from = card.getBoundingClientRect();
    const bounds = frame.getBoundingClientRect();
    const origin = {x: event.clientX, y: event.clientY};
    let next = {width: from.width, height: from.height};
    // A card on its anchor would re-centre as it grows: it holds still until released.
    const riding = handle.detached === null;
    if (riding) handle.detached = {x: from.left - bounds.left, y: from.top - bounds.top};
    const move = (pointer: PointerEvent) => {
      next = {
        width: clamp(from.width + pointer.clientX - origin.x, MIN_CARD.width, bounds.right - from.left - CARD_INSET),
        height: clamp(from.height + pointer.clientY - origin.y, MIN_CARD.height, bounds.bottom - from.top - CARD_INSET),
      };
      // Drawn directly while dragging; React hears the size once, on release.
      card.style.width = `${next.width}px`;
      card.style.height = `${next.height}px`;
      card.style.maxWidth = 'none';
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (riding) handle.detached = null;
      setSize(next);
      keep();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const attach = () => {
    handle.detached = null;
    setDetached(false);
  };

  return (
    <>
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
        <line
          ref={line => {
            handle.leader = line;
          }}
          className="stroke-foreground/40"
          strokeWidth={1}
          strokeDasharray="3 3"
          style={{display: 'none'}}
        />
        <circle
          ref={dot => {
            handle.dot = dot;
          }}
          r={3}
          className="fill-popover stroke-foreground/60"
          strokeWidth={1.5}
          style={{display: 'none'}}
        />
      </svg>
      <div
        ref={element => {
          handle.element = element;
        }}
        className="pointer-events-auto absolute left-0 top-0 will-change-transform"
        onPointerDown={event => event.stopPropagation()}
        onKeyDown={closeOnEscape(overlay)}
      >
        {/* The frame loop moves the outer box; the inner one animates in. */}
        <div
          ref={body}
          data-detached={detached || undefined}
          className={cn(
            CARD_CLASS,
            'relative animate-in fade-in-0 zoom-in-95 duration-100',
            // Fits its content until the viewer sizes it.
            size ? 'max-w-none' : 'w-max min-w-52 max-w-[min(28rem,90vw)] [&>div:nth-last-child(2)]:max-h-[min(36rem,70vh)]',
            detached && 'shadow-lg ring-foreground/20',
          )}
          style={size ? {width: size.width, height: size.height} : undefined}
        >
          <CardBody overlay={overlay} handle={startDrag} detached={detached} onAttach={attach} />
          <div
            aria-hidden
            title="Drag to resize"
            onPointerDown={startResize}
            onDoubleClick={() => {
              const card = body.current;
              if (card) card.removeAttribute('style');
              setSize(null);
            }}
            className="absolute bottom-0 right-0 flex size-4 cursor-se-resize touch-none items-end justify-end p-0.5 text-muted-foreground/50 hover:text-muted-foreground"
          >
            <svg viewBox="0 0 8 8" className="size-2">
              <path d="M7 1 1 7M7 4 4 7" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" />
            </svg>
          </div>
        </div>
      </div>
    </>
  );
};

/** A card beside the view. */
const PanelCard = ({overlay}: {overlay: SceneOverlay}) => (
  <div
    className={cn(CARD_CLASS, 'pointer-events-auto max-h-full w-80 overflow-hidden')}
    onPointerDown={event => event.stopPropagation()}
    onKeyDown={closeOnEscape(overlay)}
  >
    <CardBody overlay={overlay} />
  </div>
);

/** The HTML half of a scene: popouts on their anchors, panels beside the view, and what went wrong. */
const SceneOverlays = ({cards}: {cards: CardHandles}) => {
  const overlays = useSceneState(state => state.overlays);
  const notices = useSceneState(state => state.notices);
  const showNotices = useSceneState(state => state.settings.notices);
  const all = [...overlays.values()];
  const panels = all.filter(overlay => overlay.mode === 'panel');
  return (
    <>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {all
          .filter(overlay => overlay.mode === 'popout')
          .map(overlay => (
            <PopoutCard key={overlay.id} overlay={overlay} cards={cards} />
          ))}
      </div>
      {panels.length ? (
        <div className="pointer-events-none absolute bottom-12 right-2 top-2 flex flex-col gap-2">
          {panels.map(overlay => (
            <PanelCard key={overlay.id} overlay={overlay} />
          ))}
        </div>
      ) : null}
      {notices.size && showNotices ? (
        <div className="pointer-events-none absolute bottom-2 left-2 flex max-w-md flex-col gap-1">
          {[...notices.values()].map(notice => (
            <div
              key={notice.id}
              role="alert"
              className="pointer-events-auto rounded-lg border border-warning/40 bg-background/90 px-3 py-1.5 text-xs"
            >
              <span className="font-medium">{notice.title}</span>
              {notice.detail ? <span className="text-muted-foreground"> {notice.detail}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
};

const SettingRow = (props: {label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void}) => (
  <label className="flex items-center justify-between gap-4 py-1" title={props.hint}>
    <span className="text-xs text-muted-foreground">{props.label}</span>
    <Switch checked={props.checked} onCheckedChange={props.onChange} />
  </label>
);

const NAVIGATION_HINTS: Array<[string, string]> = [
  ['Drag', 'Move the view'],
  ['Shift + drag', 'Turn around the scene'],
  ['Right-drag', 'Turn around the scene'],
  ['Scroll', 'Zoom'],
  ['Click a part', 'Use it, where the view offers that'],
];

/**
 * Centre the view on what the stage mounts (a mikro scene, a live video): one
 * button for one mount, a choice for several. Shown only where there are mounts.
 */
const CenterOnMounts = ({className}: {className: string}) => {
  const registry = useMountRegistry();
  const mounts = useMounts();
  if (!registry || mounts.length === 0) return null;
  if (mounts.length === 1) {
    return (
      <Button
        variant="outline"
        size="xs"
        className={className}
        onClick={() => registry.requestCenter(null)}
        title={`Center the view on ${mounts[0].label}`}
      >
        <Crosshair className="h-3.5 w-3.5" />
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="xs" className={className} title="Center the view on what is mounted">
          <Crosshair className="h-3.5 w-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="end">
        <DropdownMenuItem onSelect={() => registry.requestCenter(null)}>All mounts</DropdownMenuItem>
        <DropdownMenuSeparator />
        {mounts.map(mount => (
          <DropdownMenuItem key={mount.id} onSelect={() => registry.requestCenter([mount.id])}>
            {mount.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/**
 * Debug mode: a switch per mount that brings its own debug panel (a mikro
 * scene's renderer panel), in the settings. Nothing outside debug mode, or
 * when no mount brings one.
 */
const MountDebugSettings = () => {
  const debug = useDebugMode();
  const registry = useMountRegistry();
  const mounts = useMounts().filter(mount => mount.debugPanel !== null);
  const open = useMountDebugOpen();
  if (!debug || !registry || mounts.length === 0) return null;
  return (
    <div className="mt-2 border-t border-border/60 pt-2">
      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Debug panels</p>
      {mounts.map(mount => (
        <SettingRow
          key={mount.id}
          label={mount.label}
          hint="What this mount reports about itself, shown over the view."
          checked={open.includes(mount.id)}
          onChange={checked => registry.setDebugOpen(mount.id, checked)}
        />
      ))}
    </div>
  );
};

/** The debug panels switched on in the settings, over the view; only in debug mode. */
const MountDebugPanels = () => {
  const debug = useDebugMode();
  const mounts = useMounts();
  const open = useMountDebugOpen();
  if (!debug) return null;
  return (
    <>
      {mounts.map(mount => {
        const Panel = mount.debugPanel;
        return Panel && open.includes(mount.id) ? <Panel key={mount.id} /> : null;
      })}
    </>
  );
};

/**
 * The scene's own controls, docked bottom-right like the image viewer's: where
 * to look from, and how the view is drawn. They change the viewer's picture
 * only, never the device.
 */
const SceneControls = () => {
  const store = useSceneStoreApi();
  const view = useSceneState(state => state.view.name);
  const settings = useSceneState(state => state.settings);
  const noticeCount = useSceneState(state => state.notices.size);
  const update = store.getState().updateSettings;
  const quiet = 'h-7 bg-background p-0';
  return (
    <div
      className="pointer-events-auto absolute bottom-2 right-2 z-30 flex items-center gap-2 rounded-lg border border-border/60 bg-background/60 p-1 backdrop-blur-md"
      onPointerDown={event => event.stopPropagation()}
    >
      <ButtonGroup>
        {(Object.keys(VIEW_LABELS) as SceneView[]).map(name => (
          <Button
            key={name}
            variant={view === name ? 'default' : 'outline'}
            size="xs"
            className={view === name ? 'h-7 px-2' : 'h-7 bg-background px-2'}
            onClick={() => store.getState().requestView(name)}
            title={`Look from the ${VIEW_LABELS[name].toLowerCase()} and frame everything`}
          >
            <span className="text-xs font-medium">{VIEW_LABELS[name]}</span>
          </Button>
        ))}
      </ButtonGroup>
      <Button
        variant="outline"
        size="xs"
        className={`${quiet} w-8`}
        onClick={() => store.getState().requestView(view)}
        title="Frame everything in the scene"
      >
        <Scan className="h-3.5 w-3.5" />
      </Button>
      <CenterOnMounts className={`${quiet} w-8`} />
      <Button
        variant={settings.grid ? 'default' : 'outline'}
        size="xs"
        className={settings.grid ? 'h-7 w-8 p-0' : `${quiet} w-8`}
        onClick={() => update({grid: !settings.grid})}
        title={settings.grid ? 'Hide the ground grid' : 'Show the ground grid'}
      >
        <Grid3x3 className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant={settings.autoRotate ? 'default' : 'outline'}
        size="xs"
        className={settings.autoRotate ? 'h-7 w-8 p-0' : `${quiet} w-8`}
        onClick={() => update({autoRotate: !settings.autoRotate})}
        title={settings.autoRotate ? 'Stop turning the view' : 'Turn the view slowly around the scene'}
      >
        <RotateCw className="h-3.5 w-3.5" />
      </Button>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="xs" className={`${quiet} w-8`} title="View settings and how to navigate">
            <Settings2 className="h-3.5 w-3.5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent side="top" align="end" className="w-64 p-3">
          <SettingRow
            label="Ground grid"
            hint="A grid on the floor; each bold line is half a meter."
            checked={settings.grid}
            onChange={grid => update({grid})}
          />
          <SettingRow
            label="Turn slowly"
            hint="Keeps the view circling the scene until you take over."
            checked={settings.autoRotate}
            onChange={autoRotate => update({autoRotate})}
          />
          <SettingRow
            label={noticeCount ? `Warnings (${noticeCount})` : 'Warnings'}
            hint="What is wrong with the scene, such as a binding to a part the model does not have."
            checked={settings.notices}
            onChange={notices => update({notices})}
          />
          <MountDebugSettings />
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-border/60 pt-2 text-xs">
            {NAVIGATION_HINTS.map(([gesture, effect]) => (
              <React.Fragment key={gesture}>
                <dt className="font-medium">{gesture}</dt>
                <dd className="text-muted-foreground">{effect}</dd>
              </React.Fragment>
            ))}
          </dl>
        </PopoverContent>
      </Popover>
    </div>
  );
};

/** Reports where the viewer leaves the camera (and the grid), for a scene that keeps its pose. */
const PoseKeeper = ({onPoseChange}: {onPoseChange: (pose: ScenePose) => void}) => {
  const controls = useThree(state => state.controls) as unknown as
    | (THREE.EventDispatcher<{end: object}> & {target: THREE.Vector3; object: THREE.Camera})
    | null;
  const grid = useSceneState(state => state.settings.grid);
  const report = React.useRef(onPoseChange);
  React.useEffect(() => {
    report.current = onPoseChange;
  });
  const latest = React.useCallback(() => {
    if (!controls) return;
    const {position} = controls.object;
    report.current({
      position: [position.x, position.y, position.z],
      target: [controls.target.x, controls.target.y, controls.target.z],
      grid,
    });
  }, [controls, grid]);
  React.useEffect(() => {
    if (!controls) return;
    controls.addEventListener('end', latest);
    return () => controls.removeEventListener('end', latest);
  }, [controls, latest]);
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    latest();
  }, [grid, latest]);
  return null;
};

/**
 * The ground grid, drawn or not as the viewer chose: 5 cm cells in 50 cm
 * sections over 8 m. Plain lines, which draw on WebGPU and WebGL alike (drei's
 * `Grid` is a GLSL shader and draws on neither under the WebGPU renderer).
 */
const SceneGrid = () => {
  const shown = useSceneState(state => state.settings.grid);
  const grids = React.useMemo(() => {
    const cells = new THREE.GridHelper(8, 160, '#8b8b8b', '#8b8b8b');
    const sections = new THREE.GridHelper(8, 16, '#6b6b6b', '#6b6b6b');
    for (const [grid, opacity] of [[cells, 0.35], [sections, 0.8]] as const) {
      const material = grid.material as THREE.LineBasicMaterial;
      material.transparent = true;
      material.opacity = opacity;
      material.depthWrite = false;
    }
    return [cells, sections];
  }, []);
  React.useEffect(() => () => grids.forEach(grid => grid.dispose()), [grids]);
  return shown ? (
    <>
      {grids.map(grid => (
        <primitive key={grid.uuid} object={grid} />
      ))}
    </>
  ) : null;
};

/**
 * The stage's renderer: three's WebGPU renderer, so what needs WebGPU (a mikro
 * scene mounted in it) draws beside the models; WebGL2 where the browser has no
 * WebGPU, where the models still draw.
 */
const stageRenderer = createWebGPURendererFactory({label: 'stage', allowWebGLFallback: true, antialias: true});

/**
 * No tone mapping on the stage: a camera frame or a mikro layer is shown as
 * measured, not graded. Set on the renderer because a material's `toneMapped`
 * is read only by WebGL; under WebGPU the output pass applies the renderer's.
 */
const StageToneMapping = () => {
  const gl = useThree(state => state.gl);
  React.useEffect(() => {
    gl.toneMapping = THREE.NoToneMapping;
  }, [gl]);
  return null;
};

type SceneSurfaceProps = {
  /** Where the camera starts looking from. */
  view?: SceneView;
  /** Whether the ground grid starts shown. */
  grid?: boolean;
  className?: string;
  style?: React.CSSProperties;
  frameRef?: React.Ref<HTMLDivElement>;
  /** Called for a click that hit nothing in the scene. */
  onPointerMissed?: () => void;
  /** HTML laid over the view, inside the scene's store. */
  overlay?: React.ReactNode;
  /** What a right-click on the scene offers (`DropdownMenuItem`s); nothing opens without it. */
  menu?: React.ReactNode;
  /** What stands in the scene: rendered inside the canvas. */
  children?: React.ReactNode;
  /** Where the viewer left the camera last time (a `persist` scene): it starts there. */
  pose?: ScenePose | null;
  /** Hears where the viewer leaves the camera. */
  onPoseChange?: (pose: ScenePose) => void;
};

/** How far (px) a right press may travel and still be a click: a right-drag turns the view. */
const MENU_SLOP_PX = 4;

/** The scene's right-click menu, opened where the click was. */
const SceneMenu = (props: {at: {x: number; y: number}; onClose: () => void; children: React.ReactNode}) => (
  <DropdownMenu
    open
    onOpenChange={open => {
      if (!open) props.onClose();
    }}
  >
    <DropdownMenuTrigger asChild>
      <span aria-hidden className="pointer-events-none absolute size-0" style={{left: props.at.x, top: props.at.y}} />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" side="bottom" sideOffset={2}>
      {props.children}
    </DropdownMenuContent>
  </DropdownMenu>
);

/** How many frames a preview waits for before the canvas counts as painted. */
const PAINTED_AFTER_FRAMES = 3;

/** A scene is not ready for its preview until its canvas has drawn a few frames. */
const FirstFrames = () => {
  const frames = React.useRef(0);
  const [painted, setPainted] = React.useState(false);
  useBlokReady(painted ? 'ready' : 'pending');
  useFrame(() => {
    if (painted) return;
    frames.current += 1;
    if (frames.current >= PAINTED_AFTER_FRAMES) setPainted(true);
  });
  return null;
};

/**
 * One 3D view: the renderer, camera, light rig and ground, with the HTML that
 * belongs to it laid over. A `Scene` blok opens one for itself; a host that
 * shows several scene bloks in one room opens one and renders them into it,
 * where their own `Scene` only contributes its models.
 */
export const SceneSurface = ({
  view = 'iso',
  grid = true,
  className,
  style,
  frameRef,
  onPointerMissed,
  overlay,
  menu,
  children,
  pose,
  onPoseChange,
}: SceneSurfaceProps) => {
  // What is asked for is where the scene starts; from then on it is the viewer's.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const store = React.useMemo(() => createSceneStore({view, grid: pose?.grid ?? grid}), []);
  const mounts = React.useMemo(createMountRegistry, []);
  const cards = React.useRef(new Map<string, CardHandle>());
  // A frozen tab would drop the GPU context: stay live hidden.
  useKeepTabLive();
  // ...but draw nothing while hidden. Kept live, the tab is only `display:none`,
  // and the loop (scene, grid, card tracking) ran at full rate behind other tabs.
  // Visible it still draws every frame, not on demand: the package's joint and
  // clip motions ease over frames without asking for them (`bindings.js`).
  const visible = useTabVisible();
  // A preview reads the canvas after it painted: keep the drawing buffer.
  const snapshot = useBlokSnapshotMode();
  // A thumbnail, or a host that shows the scene as a preview, gets no view controls.
  const controls = useBlokSceneControls() && !snapshot;

  // A right-click that did not drag opens the menu; the press is remembered to tell the two apart.
  const pressed = React.useRef<{x: number; y: number} | null>(null);
  const [menuAt, setMenuAt] = React.useState<{x: number; y: number} | null>(null);
  const offersMenu = menu !== undefined && menu !== null && menu !== false;

  return (
    <SceneStoreProvider value={store}>
      <MountRegistryProvider value={mounts}>
      <div
        ref={frameRef}
        className={className}
        style={style}
        onPointerDown={event => {
          pressed.current = event.button === 2 ? {x: event.clientX, y: event.clientY} : null;
        }}
        onPointerUp={event => {
          const from = pressed.current;
          pressed.current = null;
          if (!offersMenu || event.button !== 2 || !from) return;
          if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > MENU_SLOP_PX) return;
          const frame = event.currentTarget.getBoundingClientRect();
          setMenuAt({x: event.clientX - frame.left, y: event.clientY - frame.top});
        }}
        onContextMenu={event => event.preventDefault()}
      >
        <Canvas
          frameloop={visible ? 'always' : 'never'}
          className="absolute! inset-0"
          // A preview reads the canvas after it painted, which needs WebGL's kept buffer.
          gl={snapshot ? {preserveDrawingBuffer: true} : stageRenderer}
          camera={{position: VIEW_DIRECTIONS[view], fov: 40, near: 0.005, far: 200}}
          onPointerMissed={() => {
            store.getState().dismiss();
            onPointerMissed?.();
          }}
        >
          <SceneStoreProvider value={store}>
            <BlokNodeErrorSurface.Provider value={SceneErrorSurface}>
              <BlokSceneEmbedProvider value>
                <MountRegistryProvider value={mounts}>
                <MountReferencesProvider>
                <StageToneMapping />
                <ambientLight intensity={0.7} />
                <directionalLight position={[2, 4, 3]} intensity={1.6} />
                <directionalLight position={[-3, 2, -2]} intensity={0.5} />
                <SceneGrid />
                <SceneOrbitControls />
                {controls ? <ScrollNavigation /> : null}
                <CameraRig pose={pose} />
                {onPoseChange ? <PoseKeeper onPoseChange={onPoseChange} /> : null}
                {children}
                <OverlayTracker cards={cards} />
                {snapshot && <FirstFrames />}
                </MountReferencesProvider>
                </MountRegistryProvider>
              </BlokSceneEmbedProvider>
            </BlokNodeErrorSurface.Provider>
          </SceneStoreProvider>
        </Canvas>
        <SceneOverlays cards={cards} />
        {controls ? <SceneControls /> : null}
        {controls ? <MountDebugPanels /> : null}
        {overlay}
        {offersMenu && menuAt ? (
          <SceneMenu at={menuAt} onClose={() => setMenuAt(null)}>
            {menu}
          </SceneMenu>
        ) : null}
      </div>
      </MountRegistryProvider>
    </SceneStoreProvider>
  );
};

type Contracts = typeof sceneContracts;

type SceneRenderArgs = BlokRenderArgs<Contracts['Scene']['schema']>;

const SceneChildren = ({component, buildChild}: Pick<SceneRenderArgs, 'component' | 'buildChild'>) => (
  <>
    {(component.children ?? []).map(child => (
      <React.Fragment key={child.id}>{buildChild(child.id)}</React.Fragment>
    ))}
  </>
);

export type SceneFrameProps = Pick<SceneRenderArgs, 'component' | 'buildChild'> & {
  /** HTML over the canvas (beside the scene's own controls). */
  overlay?: React.ReactNode;
  /** What a right-click on the scene offers (`DropdownMenuItem`s). */
  menu?: React.ReactNode;
  /** What the scene holds; the component's children when left out. */
  children?: React.ReactNode;
};

/**
 * A scene with a canvas of its own, kept as a `Scene` asks: its camera, grid
 * and (with `persist`) the viewer's camera on this device. It always fills the
 * element it is in; the height it declares only counts where that element has
 * none to fill. A `Space` is one too, with its room around what it holds. The
 * props are read through the scene schema, which every such root extends.
 */
export const SceneFrame = ({component, buildChild, overlay, menu, children}: SceneFrameProps) => {
  const blok = useBlok(component, sceneSchema);
  const camera = useValue(blok.camera) ?? 'iso';
  const grid = useValue(blok.grid) ?? true;
  const declaredHeight = useValue(blok.height);
  // The scene fills the element it is in. The canvas is out of flow, so "100%"
  // of an element with no height of its own measures zero rather than whatever
  // the canvas happens to be; then it takes the height it declared, or a default.
  const frameRef = React.useRef<HTMLDivElement>(null);
  const [unsized, setUnsized] = React.useState(false);
  React.useLayoutEffect(() => {
    if (frameRef.current?.clientHeight === 0) setUnsized(true);
  }, []);
  const height = unsized ? (declaredHeight ?? FALLBACK_HEIGHT) : '100%';
  const persist = useValue(blok.persist) === true;
  const kept = usePersistedComponentState(component.id, persist, isScenePose);

  // A kept pose is read before the scene starts: it starts where the viewer left it.
  if (!kept.loaded) return <div ref={frameRef} className="relative w-full" style={{height}} />;

  return (
    <SceneSurface
      view={camera}
      grid={grid}
      pose={kept.initial}
      onPoseChange={persist ? kept.save : undefined}
      frameRef={frameRef}
      className="relative w-full overflow-hidden"
      style={{height}}
      overlay={overlay}
      menu={menu}
    >
      {children ?? <SceneChildren component={component} buildChild={buildChild} />}
    </SceneSurface>
  );
};

const StandaloneScene = ({component, buildChild}: SceneRenderArgs) => (
  <SceneFrame component={component} buildChild={buildChild} />
);

export const SceneRender: BlokRender<Contracts['Scene']> = args =>
  // Inside a scene that is already open, this one only adds what it holds:
  // the camera, grid and size are the surrounding scene's.
  useBlokSceneEmbedded() ? (
    <SceneChildren component={args.component} buildChild={args.buildChild} />
  ) : (
    <StandaloneScene {...args} />
  );
