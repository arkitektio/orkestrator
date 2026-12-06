import { createContext, useContext, type ReactNode } from "react";
import type { AxisCorrespondence } from "../math/draftEdge";

/** One side of a staging session: a coordinate system, as much as saving needs of it. */
export type StagingSystem = {
  id: string;
  name: string;
  axes: readonly { name: string; type: string; unit?: string | null; longName?: string | null; order?: number | null }[];
};

export type StagingPair = {
  /** Held still: the picture's world. */
  fixed: StagingSystem;
  /** Moved by the session. */
  moving: StagingSystem;
  correspondence: AxisCorrespondence;
};

const StagingContext = createContext<StagingPair | null>(null);

export const StagingPairProvider = (props: { pair: StagingPair; children: ReactNode }) => (
  <StagingContext.Provider value={props.pair}>{props.children}</StagingContext.Provider>
);

export const useStagingPair = (): StagingPair => {
  const pair = useContext(StagingContext);
  if (!pair) throw new Error("Missing RegistrationStaging.Provider");
  return pair;
};

/** Axis names in the system's own order. */
export const axisOrderOf = (system: StagingSystem): string[] =>
  [...system.axes].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((axis) => axis.name);
