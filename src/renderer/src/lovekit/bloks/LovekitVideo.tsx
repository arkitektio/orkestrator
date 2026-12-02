import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useTracks } from "@livekit/components-react";
import { Track, type RemoteVideoTrack, type Room } from "livekit-client";

import { asStructure } from "@arkitektio/bsx/renderer/bloks/shared/index";
import { useSceneNotice } from "@arkitektio/bsx/renderer/bloks/scene/context";
import { useBlok, useEventAction, useValue, type BlokRenderArgs } from "@arkitektio/bsx/renderer/runtime/index";
import { describeError } from "@/core/notify";
import { MountGroup, useMountReady } from "@/core/blok/mount/MountGroup";
import type { MountFrame } from "@/core/blok/mount/frame";
import { StreamKind, useGetStreamQuery, type VideoFormatFragment } from "@/lovekit/api/graphql";
import { useAgentRoom, useWatchedTrack } from "@/lovekit/agentRoom";
import { useConnector } from "@/lovekit/components/StreamView";

import { lovekitVideoSchema } from "./index";

/** A frame's size in pixels. */
type FrameSize = { width: number; height: number };

/**
 * Where a frame's pixels are: the row and column axes, their step and their
 * origin, and the frame's size as published (`shape`), when the format says it.
 */
type PixelGrid = {
  frame: MountFrame;
  row: { scale: number; offset: number };
  column: { scale: number; offset: number };
  published: FrameSize | null;
};

/**
 * The first two SPACE axes of a video format are its rows and columns, as an
 * image's are (y, x). An axis with no calibration steps one per pixel.
 */
export const pixelGridOf = (format: VideoFormatFragment | null | undefined): PixelGrid | null => {
  const spatial = (format?.axes ?? []).filter((axis) => axis.type === "SPACE");
  if (!format || spatial.length < 2) return null;
  const step = (name: string) => format.calibration.find((calibration) => calibration.axis === name);
  const [rowAxis, columnAxis] = spatial;
  const row = step(rowAxis.name);
  const column = step(columnAxis.name);
  const extent = (name: string) => format.shape?.[format.axes.findIndex((axis) => axis.name === name)];
  const height = extent(rowAxis.name);
  const width = extent(columnAxis.name);
  return {
    frame: {
      reference: format.reference,
      axes: [
        { name: rowAxis.name, type: "SPACE", unit: row?.unit ?? null },
        { name: columnAxis.name, type: "SPACE", unit: column?.unit ?? null },
      ],
    },
    row: { scale: row?.scale ?? 1, offset: row?.offset ?? 0 },
    column: { scale: column?.scale ?? 1, offset: column?.offset ?? 0 },
    published: width && height && width > 0 && height > 0 ? { width, height } : null,
  };
};

/**
 * A quad for a `width × height` frame: pixel (row, column) at
 * (offset + column · step, offset + row · step), the first row at v = 0 (the
 * texture is not flipped), as a mikro image layer of the same grid lies.
 */
const quadFor = (grid: PixelGrid, width: number, height: number): THREE.BufferGeometry => {
  const x0 = grid.column.offset;
  const y0 = grid.row.offset;
  const x1 = x0 + width * grid.column.scale;
  const y1 = y0 + height * grid.row.scale;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0], 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeBoundingSphere();
  return geometry;
};

/**
 * A `<video>` the track plays into, for the texture to read. It sits over the
 * canvas, full size and transparent: LiveKit's adaptive stream pauses a track
 * whose element is hidden or has no size.
 */
const useTrackVideo = (track: RemoteVideoTrack | undefined): HTMLVideoElement | null => {
  const host = useThree((state) => state.gl.domElement.parentElement);
  const [video, setVideo] = React.useState<HTMLVideoElement | null>(null);
  React.useEffect(() => {
    if (!track || !host) return;
    const element = document.createElement("video");
    element.muted = true;
    element.playsInline = true;
    element.autoplay = true;
    Object.assign(element.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      opacity: "0",
      pointerEvents: "none",
    });
    host.appendChild(element);
    track.attach(element);
    setVideo(element);
    return () => {
      track.detach(element);
      element.remove();
      setVideo(null);
    };
  }, [track, host]);
  return video;
};

/**
 * The quad is as large as the frame the publisher sends (its `shape`), not as
 * the frames that arrive: adaptive stream and simulcast hand a smaller layer to
 * a small view, and the picture must not shrink with it. The texture is made
 * again for every size that arrives: the WebGPU renderer sizes a texture once,
 * and a copy of a frame of another size fails without a word, leaving the quad
 * empty or frozen.
 */
const VideoQuad = ({ video, grid, opacity }: { video: HTMLVideoElement; grid: PixelGrid; opacity: number }) => {
  const [received, setReceived] = React.useState<FrameSize>({ width: video.videoWidth, height: video.videoHeight });
  React.useEffect(() => {
    // The publisher remakes its track when its frame size changes; a layer switch resizes too.
    const read = () => setReceived({ width: video.videoWidth, height: video.videoHeight });
    read();
    video.addEventListener("loadedmetadata", read);
    video.addEventListener("resize", read);
    return () => {
      video.removeEventListener("loadedmetadata", read);
      video.removeEventListener("resize", read);
    };
  }, [video]);
  const arrived = received.width > 0 && received.height > 0;

  const texture = React.useMemo(() => {
    if (!arrived) return null;
    const t = new THREE.VideoTexture(video);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
    // One texture per arriving size (see above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video, arrived, received.width, received.height]);
  React.useEffect(() => () => texture?.dispose(), [texture]);

  // Every drawn frame takes the newest picture: the texture's own frame callback is
  // not to be relied on for a video nobody sees (it sits transparent over the canvas).
  useFrame(() => {
    if (texture && video.readyState >= video.HAVE_CURRENT_DATA) texture.needsUpdate = true;
  });

  const size = grid.published ?? (arrived ? received : null);
  const geometry = React.useMemo(
    () => (size ? quadFor(grid, size.width, size.height) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [grid, size?.width, size?.height],
  );
  React.useEffect(() => () => geometry?.dispose(), [geometry]);
  useMountReady(geometry !== null && texture !== null);
  if (!geometry || !texture) return null;
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial key={texture.uuid} map={texture} side={THREE.DoubleSide} transparent={opacity < 1} opacity={opacity} />
    </mesh>
  );
};

/** True once `flag` has held for `ms`: a state said only if it lasts. */
const useLasting = (flag: boolean, ms: number): boolean => {
  const [lasting, setLasting] = React.useState(false);
  React.useEffect(() => {
    if (!flag) {
      setLasting(false);
      return;
    }
    const timer = setTimeout(() => setLasting(true), ms);
    return () => clearTimeout(timer);
  }, [flag, ms]);
  return flag && lasting;
};

/**
 * The stream's track in its agent's joined room, drawn on the quad once it plays.
 * Found by its name (the stream's key) as a camera or an unmarked track: a
 * publisher that sets no source publishes as unknown.
 */
const RoomVideo = ({
  room,
  stream,
  grid,
  opacity,
}: {
  room: Room;
  stream: { key: string; title: string; live?: boolean | null };
  grid: PixelGrid;
  opacity: number;
}) => {
  const tracks = useTracks([Track.Source.Camera, Track.Source.Unknown], { room, onlySubscribed: true });
  const reference = tracks.find((candidate) => candidate.publication?.trackName === stream.key);
  const video = useTrackVideo(reference?.publication?.track as RemoteVideoTrack | undefined);
  const missing = useLasting(!reference, 2_000);
  useSceneNotice(
    missing ? (stream.live === false ? `${stream.title} is offline` : `Waiting for ${stream.title}`) : null,
    missing ? `Joined the agent's room, but it publishes no track named "${stream.key}".` : undefined,
  );
  return video ? <VideoQuad video={video} grid={grid} opacity={opacity} /> : null;
};

export const LovekitVideoRender = ({ component }: BlokRenderArgs) => {
  const blok = useBlok(component, lovekitVideoSchema);
  const value = asStructure(useValue(blok.value));
  const transform = useValue(blok.transform);
  const output = useValue(blok.output);
  const onClick = useEventAction(blok, "onClick");
  const opacity = useValue(blok.opacity) ?? 1;
  const { data, error } = useGetStreamQuery({ variables: { id: String(value?.object ?? "") }, skip: !value });
  const stream = data?.stream;
  const grid = React.useMemo(() => pixelGridOf(stream?.videoFormat), [stream?.videoFormat]);

  const connector = useConnector();
  const room = useAgentRoom(stream?.agent.id, stream ? connector : undefined);
  useWatchedTrack(stream?.agent.id, stream?.key);

  const problem = !value
    ? null
    : error
      ? `The stream could not be loaded: ${describeError(error).message}`
      : stream && stream.kind !== StreamKind.Video
        ? `${stream.title} is no video stream.`
        : stream && !grid
          ? `${stream.title} declares no pixel axes (videoFormat with two SPACE axes): it cannot be placed.`
          : null;
  useSceneNotice(problem ? "A video mount cannot be drawn" : null, problem ?? undefined);
  // The room keeps trying; until it is in, the mount says why nothing is drawn.
  const unjoined = stream && room?.status === "error" ? room : null;
  useSceneNotice(
    unjoined ? `${stream?.title} cannot be watched` : null,
    unjoined ? `The agent's room could not be joined (${describeError(new Error(unjoined.error ?? "")).message}). Trying again.` : undefined,
  );

  if (!stream || !grid) return null;
  return (
    <MountGroup id={component.id} label={stream.title} frame={grid.frame} transform={transform} output={output} onClick={onClick}>
      {room?.room ? <RoomVideo room={room.room} stream={stream} grid={grid} opacity={opacity} /> : null}
    </MountGroup>
  );
};
