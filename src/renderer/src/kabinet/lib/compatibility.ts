import { useOperation } from "@/core/modules/hooks/useOperation";
import { useEffect, useState } from "react";

/**
 * Can the hub this session was granted into run an app? A flavour names the
 * services it needs (`Requirement`: a service identifier, optional or not, and
 * the versions it was written for as a specifier, `>=12.1,<14`); lok says
 * which services the hub runs, at which release, and what its last report
 * said of each one's health (`lok.hubServices`). This file matches the two: plain
 * data in, a status per requirement and a verdict per flavour out.
 *
 * The version range is advisory (kabinet: "an instance outside it is still
 * used"), so a release outside it warns and never says "cannot run".
 */

/** One service the granted hub runs, as `lok.hubServices` answers it. */
export type HubService = {
  instanceId: string;
  /** The service identifier, as a requirement's `service` names it. */
  service: string;
  name: string;
  version: string;
  /** What the hub's last report said; null when it said nothing of it. */
  healthy: boolean | null;
  reason: string | null;
};

export type GrantedHub = {
  hub: { id: string; name: string; online: boolean; reportedAt: string | null } | null;
  services: HubService[];
};

/** The parts of a requirement the matrix reads. */
export type MatchableRequirement = {
  key: string;
  service: string;
  optional: boolean;
  version?: string | null;
};

// ---------------------------------------------------------------------------
// Version specifiers (the PEP 440 subset apps write: >=, <=, >, <, ==, !=, ~=,
// a trailing .* on == / !=). Pre-release and local tags are read as their
// release: 12.1.0rc1 counts as 12.1.0.
// ---------------------------------------------------------------------------

const RELEASE = /^\s*v?(\d+(?:\.\d+)*)/i;

/** The numeric release of a version string, or undefined when it has none. */
export const releaseOf = (version: string): number[] | undefined => {
  const match = version.match(RELEASE);
  return match ? match[1].split(".").map(Number) : undefined;
};

const compare = (a: number[], b: number[]): number => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
};

/** Whether `version` starts with every part of `prefix`. */
const startsWith = (version: number[], prefix: number[]): boolean =>
  prefix.every((part, i) => (version[i] ?? 0) === part);

const CLAUSE = /^(~=|===|==|!=|>=|<=|>|<)?\s*(.+)$/;

const clauseHolds = (version: number[], clause: string): boolean | undefined => {
  const match = clause.trim().match(CLAUSE);
  if (!match) return undefined;
  const op = match[1] ?? "==";
  const raw = match[2].trim();
  const wildcard = raw.endsWith(".*");
  const target = releaseOf(wildcard ? raw.slice(0, -2) : raw);
  if (!target) return undefined;
  if (wildcard) {
    if (op === "==") return startsWith(version, target);
    if (op === "!=") return !startsWith(version, target);
    return undefined;
  }
  const order = compare(version, target);
  switch (op) {
    case "==":
    case "===":
      return order === 0;
    case "!=":
      return order !== 0;
    case ">=":
      return order >= 0;
    case "<=":
      return order <= 0;
    case ">":
      return order > 0;
    case "<":
      return order < 0;
    case "~=":
      // ~=X.Y means >=X.Y, ==X.*; it needs at least two parts.
      return target.length >= 2 && order >= 0 && startsWith(version, target.slice(0, -1));
    default:
      return undefined;
  }
};

/**
 * Whether `version` is inside `specifier`. True for no specifier; undefined
 * when either cannot be read, so the matrix says "unchecked" rather than guess.
 */
export const satisfiesSpecifier = (version: string, specifier: string | null | undefined): boolean | undefined => {
  if (!specifier?.trim()) return true;
  const release = releaseOf(version);
  if (!release) return undefined;
  let holds = true;
  for (const clause of specifier.split(",")) {
    if (!clause.trim()) continue;
    const result = clauseHolds(release, clause);
    if (result === undefined) return undefined;
    holds &&= result;
  }
  return holds;
};

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

/**
 * How one requirement fares on the hub:
 * - `meets`: an instance in the version range (or no range given), not reported unhealthy,
 * - `unchecked`: such an instance whose version or range could not be read,
 * - `outside`: there, but no instance in the range (advisory: still used),
 * - `down`: there, in range, but the hub reported it unhealthy,
 * - `absent`: not there, and the requirement is optional,
 * - `missing`: not there, and the flavour cannot run without it,
 * - `unknown`: lok names no service of the hub (a guest is told of none), so nothing can be said.
 */
export type RequirementStatus = "meets" | "unchecked" | "outside" | "down" | "absent" | "missing" | "unknown";

export type RequirementMatch = {
  status: RequirementStatus;
  /** The instance it would most likely be served by, when there is one. */
  instance?: HubService;
};

const RANK: Record<"meets" | "unchecked" | "down" | "outside", number> = { meets: 0, unchecked: 1, down: 2, outside: 3 };

const sameService = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const matchRequirement = (requirement: MatchableRequirement, hub: GrantedHub): RequirementMatch => {
  if (!hub.hub || hub.services.length === 0) return { status: "unknown" };
  const candidates = hub.services.filter((service) => sameService(service.service, requirement.service));
  if (candidates.length === 0) return { status: requirement.optional ? "absent" : "missing" };

  let best: RequirementMatch | undefined;
  for (const instance of candidates) {
    const inRange = satisfiesSpecifier(instance.version, requirement.version);
    const status: keyof typeof RANK =
      inRange === false ? "outside" : instance.healthy === false ? "down" : inRange === undefined ? "unchecked" : "meets";
    if (!best || RANK[status] < RANK[best.status as keyof typeof RANK]) best = { status, instance };
  }
  return best!;
};

/**
 * A flavour on the hub, from its requirements' statuses:
 * - `runs`: everything it needs is there and in range,
 * - `warns`: it would start, but something is outside its range, down, or unchecked,
 * - `blocked`: a service it cannot run without is not there,
 * - `unknown`: what the hub runs is not known.
 */
export type FlavourVerdict = "runs" | "warns" | "blocked" | "unknown";

export const flavourVerdict = (statuses: readonly RequirementStatus[]): FlavourVerdict => {
  if (statuses.includes("unknown")) return "unknown";
  if (statuses.includes("missing")) return "blocked";
  if (statuses.some((status) => status === "outside" || status === "down" || status === "unchecked")) return "warns";
  return "runs";
};

// ---------------------------------------------------------------------------
// Asking lok
// ---------------------------------------------------------------------------

/**
 * The granted hub's services, asked of lok once per mount. `undefined` while
 * asking; `null` when lok could not be asked (no lok, no answer), so the
 * matrix falls back to listing what the app wants.
 */
export const useGrantedHub = (): GrantedHub | null | undefined => {
  const ask = useOperation<GrantedHub>("lok.hubServices");
  const [answer, setAnswer] = useState<GrantedHub | null | undefined>(undefined);

  useEffect(() => {
    let current = true;
    ask({})
      .then(
        (hub) => hub,
        () => null,
      )
      .then((hub) => {
        if (current) setAnswer(hub);
      });
    return () => {
      current = false;
    };
  }, [ask]);

  return answer;
};
