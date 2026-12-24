import type { AxisCoords } from "../coords/axisPath";
import {
  began,
  isHold,
  isLoop,
  isRead,
  isRoutine,
  isThere,
  isTold,
  lasted,
  up,
  walk,
  type Placed,
} from "./blocks";
import type { Readout } from "./reading";

/** What ran in one turn of the loop a read is in, against time: what a timing diagram draws. */
export type Span = {
  block: number;
  /** The parts it is of; empty for a read nobody named the detector of. */
  parts: string[];
  reads: boolean;
  /** It is the read that was asked about. */
  asked: boolean;
  role: string | null;
  /** Of a routine, what it is called: it is only told of. */
  routine: string | null;
  /** In seconds from the start of the turn. */
  start: number;
  end: number;
};

const repeatsBetween = (here: Placed, outer: Placed): boolean => {
  const around = up(here);
  return around.slice(0, around.indexOf(outer)).some(isLoop);
};

/** What a diagram has a bar for: a routine has one, its steps have none. */
const isDrawn = (here: Placed, position: AxisCoords): boolean => {
  if (isRoutine(here)) return !up(here).some(isRoutine) && isThere(here, position);
  return (isHold(here) || isRead(here)) && !isTold(here);
};

/**
 * One turn of the nearest loop around a read, as its holds and reads stood in
 * it: only what is said to have begun, and lasted, at some time. Null where
 * that is less than two things, or they were all at the very same time.
 */
export const cycleOf = ({ read }: Readout, position: AxisCoords, centred: boolean): Span[] | null => {
  const around = up(read);
  const turn = around.find(isLoop) ?? around[around.length - 1];
  if (!turn) return null;
  const spans = walk(turn).flatMap((one): Span[] => {
    if (one === turn || !isDrawn(one, position) || repeatsBetween(one, turn)) return [];
    // What another channel's read is from is part of the turn as well.
    const start = began(one, position, { since: turn, centred });
    const lasting = lasted(one, position);
    if (start === null || lasting === null) return [];
    const { block } = one;
    return [
      {
        block: block.index,
        parts: isRead(one)
          ? block.part != null
            ? [block.part]
            : []
          : isRoutine(one)
            ? [...(block.parts ?? [])]
            : (block.settings ?? []).map((settings) => settings.part),
        reads: isRead(one),
        asked: one === read,
        role: block.role ?? null,
        routine: isRoutine(one) ? (block.name ?? "routine") : null,
        start,
        end: start + lasting,
      },
    ];
  });
  const [first] = spans;
  return spans.some((one) => one.start !== first.start || one.end !== first.end) ? spans : null;
};
