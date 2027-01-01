import * as React from "react";
import { useMaterializedBlokLazyQuery, type TaskBlokEnd } from "../api/graphql";
import type { BlokArgs } from "../components/blokArgs";
import { useRekuestSession } from "../session/hooks";

/** A live inform as it is now: whole at every change, the highest `revision` the newest. */
export type LiveBlok = {
  id: string;
  /** The blok it draws: another one once its task redrew it. */
  blok: string;
  args: BlokArgs | null;
  revision: number;
  ended: TaskBlokEnd | null;
};

/** What `next` changed since `before`: the args it did not touch keep what the viewer made of them. */
export const changedArgs = (before: BlokArgs | null, next: BlokArgs | null): BlokArgs =>
  Object.fromEntries(
    Object.entries(next ?? {}).filter(
      ([key, value]) => !before || !(key in before) || JSON.stringify(before[key]) !== JSON.stringify(value),
    ),
  );

/**
 * Follow a blok its task changes while it is shown (`with ui.scan(...) as live:`), over the
 * window's session (`blok:<materialization>`): its changed args go to `onArgs`, and once the task
 * redrew it the materialization is read again. A server that has no such topic refuses it, and
 * the blok stays as it opened. Null until the first answer, or while not `active`.
 */
export const useLiveBlok = (
  materialized: { id: string; blok: { id: string } },
  active: boolean,
  onArgs: (changed: BlokArgs) => void,
): LiveBlok | null => {
  const session = useRekuestSession();
  const [live, setLive] = React.useState<LiveBlok | null>(null);
  const tell = React.useRef(onArgs);
  React.useEffect(() => {
    tell.current = onArgs;
  });
  const { id } = materialized;

  React.useEffect(() => {
    if (!active) return undefined;
    let newest: LiveBlok | null = null;
    const hear = (next: LiveBlok | null | undefined) => {
      if (!next || (newest && next.revision <= newest.revision)) return;
      newest = next;
      setLive(next);
    };
    return session.watch(`blok:${id}`, {
      onResync: (snapshot) => hear((snapshot as { blok?: LiveBlok | null }).blok),
      onData: (item) => hear((item as { update?: LiveBlok }).update),
    });
  }, [active, id, session]);

  const now = live?.id === id ? live : null;
  const told = React.useRef<LiveBlok | null>(null);
  React.useEffect(() => {
    if (!now) return;
    const changed = changedArgs(told.current?.id === now.id ? told.current.args : null, now.args);
    told.current = now;
    if (Object.keys(changed).length > 0) tell.current(changed);
  }, [now]);

  // Redrawn: the cache holds the tree it had, for every place that shows it.
  const [read] = useMaterializedBlokLazyQuery({ fetchPolicy: "network-only" });
  const drawn = now?.blok;
  const shown = materialized.blok.id;
  React.useEffect(() => {
    if (drawn && drawn !== shown) void read({ variables: { id } });
  }, [drawn, id, read, shown]);

  return now;
};
