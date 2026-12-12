import { reportErrorAs } from "@/core/notify";
import React from "react";
import { useMikro } from "../../api/funcs";
import {
  type EntityGraphEdgeKind,
  type EntityGraphFragment,
  EntityGraphLineage,
  RoleDirection,
  UnfoldEntityGraphDocument,
  type UnfoldEntityGraphQuery,
  type UnfoldEntityGraphQueryVariables,
} from "../../api/graphql";
import { type EntityGraphState, foldEntityGraph, type GraphNode, mergeEntityGraph } from "./entityGraph";
import { type Port, portKey } from "./lineageLanes";

/**
 * The graph a canvas explores: the page's answer, and what unfolding nodes
 * brought in since. `toggle` unfolds a node (asking the server what is around
 * it, leaving out what is already drawn) or folds it back. `origin` names the
 * node the last change grew from, for the canvas to grow it out of.
 */
export const useEntityGraph = (answer: EntityGraphFragment, include: EntityGraphEdgeKind[], lineage: EntityGraphLineage) => {
  const client = useMikro();
  const [state, setState] = React.useState<EntityGraphState>(() => mergeEntityGraph(null, answer));
  const latest = React.useRef(state);
  latest.current = state;
  const merged = React.useRef(answer);
  React.useEffect(() => {
    if (merged.current === answer) return;
    merged.current = answer;
    setState((current) => mergeEntityGraph(current, answer));
  }, [answer]);

  const [loading, setLoading] = React.useState<string | null>(null);
  const origin = React.useRef<string | null>(null);

  /** Ask what is around `keys` and merge it in, remembered as brought by `from` (a node, or a port); it grows out of `grow`. */
  const ask = async (from: string, variables: Omit<UnfoldEntityGraphQueryVariables, "exclude" | "include">, grow = from) => {
    setLoading(from);
    try {
      const { data } = await client.query<UnfoldEntityGraphQuery, UnfoldEntityGraphQueryVariables>({
        query: UnfoldEntityGraphDocument,
        variables: { include, lineage, ...variables, exclude: Object.keys(latest.current.nodes) },
        // Merged into the picture once; a cached copy would only be a second one.
        fetchPolicy: "no-cache",
      });
      origin.current = grow;
      setState((current) => mergeEntityGraph(current, data.entityGraphUnfold, from));
    } finally {
      setLoading(null);
    }
  };

  const unfold = (node: GraphNode) => ask(node.key, { keys: [node.key], depth: 1 });

  /** Fold a node that was unfolded, or unfold one with more around it. */
  const toggle = (key: string) => {
    if (loading) return;
    const node = state.nodes[key];
    if (!node) return;
    origin.current = key;
    if (state.unfolded.includes(key)) setState((current) => foldEntityGraph(current, key));
    else if (node.hasMore) unfold(node).catch(reportErrorAs("Couldn't load what is around it"));
  };

  /**
   * Open a role of a step, back (a top port: what went in, and where it came
   * from) or forth (a bottom port: what came out or carried on, and where it
   * went next), so the picture ends on steps again. What waits on the port is
   * walked on from in time's direction; a port with nothing waiting asks the
   * step for more in that role, and their steps. Again, it folds.
   */
  const togglePort = (step: GraphNode, port: Port) => {
    if (loading) return;
    const key = portKey(step.key, port);
    origin.current = step.key;
    if (state.unfolded.includes(key)) {
      setState((current) => foldEntityGraph(current, key));
      return;
    }
    const back = port.side === "in";
    const at = step.start ? new Date(step.start as string) : null;
    // Back: only what happened before the step (and the step itself); forth: from it on.
    const events = at ? (back ? { to: new Date(at.getTime() + 1).toISOString() } : { from: at.toISOString() }) : undefined;
    const way = back ? EntityGraphLineage.Up : EntityGraphLineage.Down;
    const asked = port.hidden.length
      ? ask(key, { keys: port.hidden.map((thing) => thing.key), depth: 1, lineage: way, events }, step.key)
      : ask(
          key,
          {
          keys: [step.key],
          depth: 2,
          lineage: way,
          events,
          partners: {
            roles: port.asked ? [port.asked] : undefined,
            directions: back ? [RoleDirection.In, RoleDirection.Through] : [RoleDirection.Out, RoleDirection.Through],
          },
          },
          step.key,
        );
    asked.catch(reportErrorAs("Couldn't load more of that role"));
  };

  /** The ports opened so far: their things are drawn. */
  const openPorts = React.useMemo(() => new Set(state.unfolded.filter((key) => key.includes("|"))), [state.unfolded]);

  return { state, loading, origin, toggle, togglePort, openPorts };
};
