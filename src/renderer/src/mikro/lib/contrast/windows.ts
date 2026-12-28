import { ContrastWeighting } from "@/mikro/api/graphql";
import { anchorSaying, type Pinned } from "../anchorSays";
import type { Meaning } from "../valuesText";
import { type ContrastLike, plainSignal } from "./contrastText";
import { isHounsfield } from "./hounsfield";

export type ContrastWindow = { min: number; max: number };
export type WindowPreset = ContrastWindow & { label: string };

const around = (label: string, level: number, width: number): WindowPreset => ({ label, min: level - width / 2, max: level + width / 2 });

const SOFT_TISSUE = around("Soft tissue", 40, 400);

/** The windows a CT is usually read in, by level and width in Hounsfield units. */
export const HOUNSFIELD_WINDOWS: readonly WindowPreset[] = [
  SOFT_TISSUE,
  around("Lung", -600, 1500),
  around("Bone", 400, 1800),
  around("Brain", 40, 80),
  around("Vessels", 300, 600),
];

type ScanAnchor = Pinned & {
  meaning?: Meaning | null;
  contrast?: ContrastLike | null;
  valueHistogram?: { p1?: number | null; p99?: number | null } | null;
};

/**
 * The window a CT or MR image is drawn in while nobody has set one. In
 * Hounsfield units the soft tissue one; else, as the numbers then stand for
 * nothing by themselves, from the 1st to the 99th percentile. Null: it is
 * neither, or nothing says how its values are spread.
 */
export const defaultWindow = (
  anchors: readonly ScanAnchor[],
  picked: readonly { axis: string; value: number }[],
): ContrastWindow | null => {
  const meaning = anchorSaying(anchors, picked, (anchor) => anchor.meaning)?.meaning ?? null;
  if (isHounsfield(meaning)) return { min: SOFT_TISSUE.min, max: SOFT_TISSUE.max };
  const contrast = anchorSaying(anchors, picked, (anchor) => anchor.contrast)?.contrast;
  // A phase or a speed keeps its whole range: its ends mean something.
  if (!contrast || !(plainSignal(meaning) || contrast.weighting === ContrastWeighting.Attenuation)) return null;
  const spread = anchorSaying(anchors, picked, (anchor) => anchor.valueHistogram)?.valueHistogram;
  return spread?.p1 != null && spread.p99 != null && spread.p99 > spread.p1 ? { min: spread.p1, max: spread.p99 } : null;
};
