import { Badge } from "@/core/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/ui/tooltip";
import { cn } from "@/core/util/utils";
import { formatDistanceToNow } from "date-fns";
import { Check, CircleHelp, Minus, TriangleAlert, X } from "lucide-react";
import { useMemo } from "react";
import {
  flavourVerdict,
  matchRequirement,
  type FlavourVerdict,
  type GrantedHub,
  type MatchableRequirement,
  type RequirementMatch,
  type RequirementStatus,
} from "../lib/compatibility";

/** The parts of a requirement the matrix shows. */
export type MatrixRequirement = MatchableRequirement & { description?: string | null };

export type MatrixFlavour = { id?: string; name?: string; requirements: readonly MatrixRequirement[] };

const STATUS: Record<RequirementStatus, { icon: typeof Check; className: string; label: string }> = {
  meets: { icon: Check, className: "text-success", label: "Meets it" },
  unchecked: { icon: Check, className: "text-muted-foreground", label: "There; its version could not be compared" },
  outside: { icon: TriangleAlert, className: "text-warning", label: "There, but outside the versions it was written for" },
  down: { icon: TriangleAlert, className: "text-warning", label: "There, but the hub reported it unhealthy" },
  absent: { icon: Minus, className: "text-muted-foreground", label: "Not on this hub; optional, so it runs without it" },
  missing: { icon: X, className: "text-destructive", label: "Not on this hub; it cannot run without it" },
  unknown: { icon: CircleHelp, className: "text-muted-foreground", label: "What this hub runs is not known to you" },
};

const VERDICT: Record<FlavourVerdict, { label: string; className: string }> = {
  runs: { label: "Runs here", className: "text-success" },
  warns: { label: "Runs, with warnings", className: "text-warning" },
  blocked: { label: "Cannot run here", className: "text-destructive" },
  unknown: { label: "Unknown", className: "text-muted-foreground" },
};

const StatusIcon = ({ match }: { match: RequirementMatch }) => {
  const { icon: Icon, className, label } = STATUS[match.status];
  const reason = match.status === "down" ? match.instance?.reason : null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn("inline-flex", className)} aria-label={label}>
          <Icon className="size-4" />
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {reason ? `: ${reason}` : ""}
      </TooltipContent>
    </Tooltip>
  );
};

const keySet = (flavour: MatrixFlavour) =>
  flavour.requirements
    .map((r) => `${r.key}\u0000${r.version ?? ""}\u0000${r.optional}`)
    .sort()
    .join("\u0001");

/**
 * What an app wants of the services, next to what the hub this session was
 * granted into runs: one row per requirement (by key), its version range,
 * the release the hub runs, and whether it is met. Flavours get a column each
 * only when they want different things; otherwise one status column says it
 * for all of them. Without an answer from lok (`hub` null) it lists what the
 * app wants and nothing about the hub.
 */
export const HubCompatibility = ({
  flavours,
  hub,
}: {
  flavours: readonly MatrixFlavour[];
  /** `undefined` while lok is asked, `null` when it could not be. */
  hub: GrantedHub | null | undefined;
}) => {
  const rows = useMemo(() => {
    const byKey = new Map<string, { key: string; service: string; versions: Set<string>; optional: boolean; description?: string | null }>();
    for (const requirement of flavours.flatMap((flavour) => flavour.requirements)) {
      const row = byKey.get(requirement.key);
      if (row) {
        row.optional &&= requirement.optional;
        if (requirement.version) row.versions.add(requirement.version);
        row.description ??= requirement.description;
      } else {
        byKey.set(requirement.key, {
          key: requirement.key,
          service: requirement.service,
          versions: new Set(requirement.version ? [requirement.version] : []),
          optional: requirement.optional,
          description: requirement.description,
        });
      }
    }
    return [...byKey.values()].sort((a, b) => Number(a.optional) - Number(b.optional) || a.key.localeCompare(b.key));
  }, [flavours]);

  // A column per flavour only says something when they differ.
  const perFlavour = useMemo(() => flavours.length > 1 && new Set(flavours.map(keySet)).size > 1, [flavours]);
  const known = hub?.hub ? hub : null;

  const matches = useMemo(() => {
    if (!known) return null;
    return flavours.map((flavour) => {
      const byKey = new Map(flavour.requirements.map((r) => [r.key, matchRequirement(r, known)]));
      return { byKey, verdict: flavourVerdict([...byKey.values()].map((m) => m.status)) };
    });
  }, [flavours, known]);

  if (rows.length === 0) return <p className="text-xs text-muted-foreground">No service requirements.</p>;

  // With one column for all, a row's status is the worst any flavour gets.
  const overall = (key: string): RequirementMatch | undefined => {
    const all = matches?.map((m) => m.byKey.get(key)).filter((m): m is RequirementMatch => !!m) ?? [];
    const order: RequirementStatus[] = ["missing", "unknown", "outside", "down", "unchecked", "absent", "meets"];
    return all.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))[0];
  };
  const overallVerdict = matches ? flavourVerdict(matches.flatMap((m) => [...m.byKey.values()].map((x) => x.status))) : null;

  const hubName = known?.hub?.name;

  return (
    <div className="flex flex-col gap-2">
      {known?.hub && (
        <p className="text-xs text-muted-foreground">
          Against the services of <span className="font-medium text-foreground">{hubName}</span>, the hub you are signed in to
          {known.hub.reportedAt
            ? `, with their health as it reported ${formatDistanceToNow(new Date(known.hub.reportedAt), { addSuffix: true })}`
            : ", which has not reported their health yet"}
          {!known.hub.online && " · the hub is offline now"}
          {!perFlavour && overallVerdict && (
            <>
              {" · "}
              <span className={cn("font-medium", VERDICT[overallVerdict].className)}>{VERDICT[overallVerdict].label}</span>
            </>
          )}
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground">
              <th className="py-1.5 pr-3 font-medium">Service</th>
              <th className="py-1.5 pr-3 font-medium">Wants</th>
              {known && <th className="py-1.5 pr-3 font-medium">On {hubName}</th>}
              {known && !perFlavour && <th className="w-8 py-1.5 font-medium" />}
              {known &&
                perFlavour &&
                flavours.map((flavour, i) => (
                  <th key={flavour.id ?? i} className="py-1.5 pr-3 text-center font-medium">
                    <div className="normal-case tracking-normal text-foreground">{flavour.name ?? `Flavour ${i + 1}`}</div>
                    {matches && (
                      <div className={cn("normal-case tracking-normal", VERDICT[matches[i].verdict].className)}>
                        {VERDICT[matches[i].verdict].label}
                      </div>
                    )}
                  </th>
                ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const shown = overall(row.key);
              return (
                <tr key={row.key} className="border-b last:border-b-0 align-top">
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="break-all font-mono text-xs">{row.service}</span>
                      {row.optional && <Badge variant="outline">optional</Badge>}
                    </div>
                    {row.description && <p className="text-xs text-muted-foreground">{row.description}</p>}
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs text-muted-foreground">
                    {row.versions.size ? [...row.versions].join(" / ") : "any"}
                  </td>
                  {known && (
                    <td className="py-2 pr-3 font-mono text-xs">
                      {shown?.instance ? (
                        shown.instance.version
                      ) : (
                        <span className="text-muted-foreground">{shown?.status === "unknown" ? "?" : "—"}</span>
                      )}
                    </td>
                  )}
                  {known && !perFlavour && <td className="py-2">{shown && <StatusIcon match={shown} />}</td>}
                  {known &&
                    perFlavour &&
                    matches?.map((m, i) => {
                      const match = m.byKey.get(row.key);
                      return (
                        <td key={flavours[i].id ?? i} className="py-2 pr-3 text-center">
                          {match ? <StatusIcon match={match} /> : <span className="text-muted-foreground">·</span>}
                        </td>
                      );
                    })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
