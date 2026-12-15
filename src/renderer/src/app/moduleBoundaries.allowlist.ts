/**
 * Edges into a module that are tolerated, each with its reason:
 *  - `kept`: intended (a declared dependency, or lok as the session service,
 *    or the port system speaking rekuest's schema);
 *  - `open`: still to invert into a host slot or a builtin.
 * Not enforced: an edge missing here does not fail (mikro builds on rekuest's
 * bloks). The test still fails on an entry that no longer occurs, so what is
 * listed stays true. Keys are `from -> to` owners (see `ownerOf` in the test).
 */
export const EDGE_ALLOWLIST: Record<string, string> = {
  "alpaka -> kabinet": "open: alpaka chat runs actions on kabinet definitions/pods",
  "alpaka -> rekuest": "open: alpaka's agent chat assigns rekuest actions (candidate: requires rekuest, like fluss)",
  "fluss -> rekuest": "kept: fluss declares requires.services [\"rekuest\"]",
  "host:agent -> rekuest": "kept: the in-app agent assigns and serializes rekuest actions",
  "host:app -> lok": "kept: lok is the session service (identity/brand sync, services page, hero)",
  "host:app -> rekuest": "kept: the port widget registry speaks rekuest",
  "host:blok -> rekuest": "kept: a blok's human port offers rekuest's Do it myself",
  "host:connection -> lok": "kept: hub health and the connection doctor ask lok (session service)",
  "host:modules -> rekuest": "kept: task hooks run on rekuest task events",
  "kabinet -> rekuest": "kept: kabinet declares requires.services [\"rekuest\"] (its smart section installs definitions through rekuest)",
  "mikro -> rekuest": "kept: mikro declares requires.services [\"rekuest\"] (planning a protocol on the calendar, behaviour suggestions assign and track rekuest actions)",
};
