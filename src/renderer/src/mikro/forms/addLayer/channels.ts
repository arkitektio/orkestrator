/**
 * The channel checklist of a multichannel lens: one row per channel, one layer
 * per ticked row. Rows say what the channel is called, its declared colour,
 * whether this scene draws it, and how a template scene (the lens' default
 * scene, by default) draws it -- whose channels and look the form starts from.
 *
 * Pure, like the rest of addLayer.
 */

import {
  CHANNEL_CYCLE,
  extentOf,
  stagedIntensityLayers,
  type LensLike,
  type StagedScene,
} from "./engine";

/** What a layer's look carries over from a template; unset fields are the server's declared look. */
export type ChannelLook = {
  colormap?: string | null;
  climMin?: number | null;
  climMax?: number | null;
  gamma?: number | null;
  blending?: string | null;
};

export type ChannelRow = {
  /** Dataset index along the channel axis: what the channel lens is cut at. */
  index: number;
  label: string;
  /** The declared colour as CSS, for a swatch. */
  color: string | null;
  inScene: boolean;
  /** How the template scene draws it, or null when it does not. */
  template: ChannelLook | null;
};

export type AnchorLike = {
  coordinates: unknown;
  channelLabel?: { label: string } | null;
  positionLabel?: { label: string } | null;
};

const css = (rgba: readonly number[] | null | undefined) =>
  rgba && rgba.length >= 3 ? `rgb(${Math.round(rgba[0])} ${Math.round(rgba[1])} ${Math.round(rgba[2])})` : null;

/** The anchor's name for one channel: a person's label first, then ingest's. */
const labelAt = (anchors: readonly AnchorLike[], axis: string, index: number) => {
  const anchor = anchors.find((candidate) => {
    const coordinates = candidate.coordinates as Record<string, unknown> | null;
    return coordinates?.[axis] === index && (candidate.positionLabel || candidate.channelLabel);
  });
  return anchor?.positionLabel?.label ?? anchor?.channelLabel?.label ?? null;
};

export const channelRows = (input: {
  lens: LensLike;
  axis: string;
  /** The lens' dataset as a graph node key: how staged layers are matched. */
  nodeKey: string;
  staged: StagedScene;
  anchors: readonly AnchorLike[];
  /** `displayColors`, in the lens' channel order. */
  colors: readonly (readonly number[] | null)[];
  template: StagedScene | null;
}): ChannelRow[] => {
  const { lens, axis } = input;
  const slice = (lens.slices ?? []).find((candidate) => candidate.axis === axis);
  const shown = new Set(stagedIntensityLayers(input.staged, input.nodeKey, axis).map((entry) => entry.channel));
  const templated = new Map(
    input.template
      ? stagedIntensityLayers(input.template, input.nodeKey, axis).map((entry) => [entry.channel, entry.layer])
      : [],
  );
  return Array.from({ length: extentOf(lens, axis) }, (_, local) => {
    const index = (slice?.start ?? 0) + local * Math.max(1, slice?.step ?? 1);
    const layer = templated.get(index);
    return {
      index,
      label: labelAt(input.anchors, axis, index) ?? `Channel ${index}`,
      color: css(input.colors[local]),
      inScene: shown.has(index),
      template: layer
        ? {
            colormap: layer.colormap,
            climMin: layer.climMin,
            climMax: layer.climMax,
            gamma: layer.gamma,
            blending: layer.blending,
          }
        : null,
    };
  });
};

/** What starts ticked: the template's channels when it draws any, else every one; never one already here. */
export const initialPick = (rows: readonly ChannelRow[]): number[] => {
  const open = rows.filter((row) => !row.inScene);
  const templated = open.filter((row) => row.template);
  return (templated.length ? templated : open).map((row) => row.index);
};

/**
 * The look one new layer gets: the template's, else nothing for a channel with
 * a declared colour (the server applies it), else the next colour of the cycle.
 */
export const lookOf = (row: ChannelRow, position: number): ChannelLook =>
  row.template ?? (row.color ? {} : { colormap: CHANNEL_CYCLE[position % CHANNEL_CYCLE.length] });
