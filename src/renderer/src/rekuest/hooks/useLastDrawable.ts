import * as React from "react";
import { normalizeBlokComponentTree, preflightBlokDocument } from "@arkitektio/bsx/renderer/runtime/index";
import { defaultBlokCatalog } from "@/core/blok/catalog";
import { shownContent, type MaterializedBlokData } from "../components/MaterializedBlokRenderer";

const draws = (materialized: MaterializedBlokData): boolean => {
  const { roots } = normalizeBlokComponentTree(shownContent(materialized).componentTree as unknown[] | null);
  return preflightBlokDocument(roots, defaultBlokCatalog).errors.length === 0;
};

/**
 * What to draw of a blok its task may redraw: `materialized`, or the last drawing of it without
 * errors while the newest has some (a component this app does not know), which is then `behind`.
 * The server holds a blok to no catalog, so only here such a redraw shows.
 */
export const useLastDrawable = <T extends MaterializedBlokData>(
  materialized: T,
  active: boolean,
): { drawn: T; behind: boolean } => {
  const good = React.useMemo(() => !active || draws(materialized), [active, materialized]);
  const [last, setLast] = React.useState<T | null>(good ? materialized : null);
  if (good && last !== materialized) setLast(materialized);
  const behind = !good && last?.id === materialized.id;
  return { drawn: behind && last ? last : materialized, behind };
};
