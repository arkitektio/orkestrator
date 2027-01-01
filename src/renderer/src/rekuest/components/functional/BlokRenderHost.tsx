import * as React from "react";
import { createPortal } from "react-dom";
import { ErrorBoundary } from "react-error-boundary";
import BlokRenderer from "@arkitektio/bsx/renderer/BlokRenderer";
import { captureSnapshot } from "@arkitektio/bsx/preview/snapshot";
import { BlokReadyProvider, type BlokReadySignal } from "@arkitektio/bsx/preview/snapshotMode";
import { measureFaults } from "@/core/blok/render/measureFaults";
import { BlokRenderRefusal, provideBlokRenderer, type BlokDrawing, type BlokRendering } from "@/core/blok/render/renderBlok";
import { inlinePictures, snapshotToPng } from "@/core/blok/render/snapshotToPng";
import { RekuestDemoHost } from "@/rekuest/components/DemoBlokRenderer";

/** How long the drawing must stay unchanged: objects it shows are still being fetched. */
const SETTLE_MS = 700;
/** What has not settled by then is pictured as it is, and said to be loading. */
const GIVE_UP_MS = 15_000;
/** The long edge a model reads at full detail. */
const MAX_PICTURE_EDGE = 1568;
const PADDING = 16;
/** A part that still says it is loading and has not changed for this long will not: a blok may draw a skeleton on purpose. */
const BUSY_MS = 5_000;
/** A display that says it is still loading. */
const BUSY = '[aria-busy="true"], .animate-pulse, .animate-spin';

const REFUSE_EVERY_ACTION = () => true;

type Job = {
  id: number;
  drawing: BlokDrawing;
  resolve: (rendering: BlokRendering) => void;
  reject: (error: Error) => void;
};

/**
 * Draws the bloks somebody asked to look at (`core/blok/render/renderBlok`),
 * one at a time and out of sight: over the app, but wholly transparent. Not
 * beside the screen, where pictures that load once they come into view never
 * would.
 */
export const BlokRenderHost = () => {
  const [jobs, setJobs] = React.useState<readonly Job[]>([]);

  React.useEffect(() => {
    const waiting = new Set<Job>();
    let next = 0;
    const stop = provideBlokRenderer(
      (drawing) =>
        new Promise((resolve, reject) => {
          const settle =
            <T,>(tell: (value: T) => void) =>
            (value: T) => {
              waiting.delete(job);
              setJobs((current) => current.filter((other) => other !== job));
              tell(value);
            };
          const job: Job = { id: next++, drawing, resolve: settle(resolve), reject: settle(reject) };
          waiting.add(job);
          setJobs((current) => [...current, job]);
        }),
    );
    return () => {
      stop();
      waiting.forEach((job) => job.reject(new BlokRenderRefusal("Orkestrator disconnected while drawing.")));
    };
  }, []);

  const job = jobs[0];
  return job ? createPortal(<Drawing key={job.id} job={job} />, document.body) : null;
};

/** A window nobody sees paints no frames: do not wait for one for long. */
const nextFrame = () =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 200);
    requestAnimationFrame(() => {
      clearTimeout(timer);
      resolve();
    });
  });

const within = <T,>(ms: number, work: Promise<T>): Promise<T | void> =>
  Promise.race([work, new Promise<void>((resolve) => setTimeout(resolve, ms))]);

const picture = async (element: HTMLElement, known: string[], refused: ReadonlySet<string>): Promise<BlokRendering> => {
  await nextFrame();
  await nextFrame();
  await document.fonts?.ready;
  await within(
    5000,
    Promise.all(Array.from(element.querySelectorAll("img")).map((image) => image.decode().catch(() => undefined))),
  );
  const problems = [...known, ...measureFaults(element, refused)];
  // Drawn, measured, and this drawing's own: from here on its elements may be changed.
  for (const image of await inlinePictures(element)) {
    problems.push(`The picture ${JSON.stringify(image.getAttribute("alt") ?? "")} shows in the app, but could not be copied into this one.`);
  }
  // A failed node is part of this picture; `captureSnapshot` keeps no drawing that has one.
  element.querySelectorAll("[data-blok-error]").forEach((failed) => failed.removeAttribute("data-blok-error"));
  const snapshot = await captureSnapshot(element);
  if (!snapshot || snapshot.height === 0) throw new BlokRenderRefusal("The blok drew nothing.");
  const scale = Math.min(2, MAX_PICTURE_EDGE / Math.max(snapshot.width, snapshot.height));
  if (scale < 0.75) problems.push(`The blok is ${snapshot.height} px tall, so the picture is scaled down.`);
  return { picture: await snapshotToPng(snapshot, scale), width: snapshot.width, height: snapshot.height, problems };
};

/** Brings every part of a drawing taller than the window into view once, so that it loads. */
const pageThrough = async (element: HTMLElement) => {
  // A window without a screen can be a pixel tall.
  const page = Math.max(window.innerHeight, 200);
  for (let top = page; top < element.offsetHeight; top += page) {
    element.style.top = `${-top}px`;
    await nextFrame();
    await nextFrame();
  }
  element.style.top = "0";
};

const Drawing = ({ job }: { job: Job }) => {
  const container = React.useRef<HTMLDivElement>(null);
  const [holding, setHolding] = React.useState(0);
  const [late, setLate] = React.useState(false);
  const reported = React.useRef(new Set<string>());
  const paged = React.useRef(false);
  const signal = React.useMemo<BlokReadySignal>(
    () => ({
      fail: (reason) => void reported.current.add(reason),
      hold: () => {
        setHolding((count) => count + 1);
        let released = false;
        return () => {
          if (released) return;
          released = true;
          setHolding((count) => count - 1);
        };
      },
    }),
    [],
  );

  React.useEffect(() => {
    const timer = setTimeout(() => setLate(true), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    const element = container.current;
    if (!element || (holding > 0 && !late)) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let unchangedSince = performance.now();
    const take = async () => {
      if (!paged.current) {
        paged.current = true;
        if (element.offsetHeight > window.innerHeight) {
          await pageThrough(element);
          if (cancelled) return;
          if (!late) {
            clearTimeout(timer);
            timer = setTimeout(take, SETTLE_MS);
            return;
          }
        }
      }
      const busy = !!element.querySelector(BUSY);
      if (busy && !late && performance.now() - unchangedSince < BUSY_MS) {
        timer = setTimeout(take, SETTLE_MS);
        return;
      }
      cancelled = true;
      observer.disconnect();
      const problems = [...reported.current];
      if (busy || holding > 0) problems.push("A part of it was still loading when the picture was taken.");
      picture(element, problems, job.drawing.refused).then(job.resolve, job.reject);
    };
    const observer = new MutationObserver(() => {
      if (cancelled) return;
      unchangedSince = performance.now();
      clearTimeout(timer);
      timer = setTimeout(take, SETTLE_MS);
    });
    if (late) void take();
    else {
      observer.observe(element, { subtree: true, childList: true, attributes: true, characterData: true });
      timer = setTimeout(take, SETTLE_MS);
    }
    return () => {
      cancelled = true;
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [holding, late, job]);

  const { roots, state, width, height } = job.drawing;
  return (
    <div
      ref={container}
      aria-hidden
      inert
      // Transparent, not hidden: a canvas must still paint to be read.
      style={{ position: "fixed", left: 0, top: 0, zIndex: -1, opacity: 0, width: width + 2 * PADDING, contain: "layout style", pointerEvents: "none" }}
    >
      <div className="bg-background text-foreground" style={{ padding: PADDING }}>
        <div style={{ width, height: height ?? undefined }}>
          <ErrorBoundary
            fallbackRender={({ error }) => (
              <div data-blok-error="blok">{error instanceof Error ? error.message : String(error)}</div>
            )}
          >
            <React.Suspense fallback={<div aria-busy="true" />}>
              <BlokReadyProvider value={signal}>
                <RekuestDemoHost>
                  <BlokRenderer
                    surfaceId={`render-${job.id}`}
                    uiComponents={roots}
                    initialState={state}
                    chrome="none"
                    sceneControls={false}
                    refuseAction={REFUSE_EVERY_ACTION}
                  />
                </RekuestDemoHost>
              </BlokReadyProvider>
            </React.Suspense>
          </ErrorBoundary>
        </div>
      </div>
    </div>
  );
};
