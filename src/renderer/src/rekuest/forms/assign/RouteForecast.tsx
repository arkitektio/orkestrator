import { toPins, type ResolvedDependencyInput } from "@arkitektio/bsx/ports/dependencies/tree";
import { RekuestTask } from "@/core/linkers";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { useRouteForecastQuery, type RouteForecastQuery } from "@/rekuest/api/graphql";
import { useAssign } from "@/rekuest/hooks/useAssign";
import { GraduationCap, Route } from "lucide-react";
import { useWatch, type Control, type FieldValues } from "react-hook-form";
import { useNavigate } from "react-router-dom";

const POLL_MS = 10_000;

type Forecast = RouteForecastQuery["dependencyTree"];

/**
 * The dry run of the form's pins, apart from the tree bsx polls (a server without routes
 * refuses this alone): what each route will do.
 */
export const useRouteForecast = (
  implementation: { id: string; dependencies: readonly unknown[] } | null | undefined,
  control: Control<FieldValues>,
): Forecast | undefined => {
  const watched = useWatch({ control, name: "dependencies" }) as ResolvedDependencyInput[] | undefined;
  // Nothing to forecast without dependencies: routes are carried by them.
  const idle = !implementation || implementation.dependencies.length === 0;
  const { data } = useRouteForecastQuery({
    variables: {
      input: {
        implementation: implementation?.id ?? "",
        dependencies: toPins(watched),
      },
    },
    skip: idle,
    pollInterval: POLL_MS,
    fetchPolicy: "network-only",
  });
  return idle ? undefined : data?.dependencyTree;
};

/**
 * The routes that will hold under the form's pins: a move along one that is unmet
 * (untaught, stale, in the way, the mover's state) waits until a person sees to it. Never
 * blocks the start. A pair its mover can be taught offers Teach.
 */
type Teach = NonNullable<Forecast>["routes"][number]["teach"][number];

/** Teach the mover this pair: runs its teaching action, which asks for the way. The route is
 *  recorded once that task completes. */
const TeachButton = ({ teach }: { teach: Teach }) => {
  const { assign } = useAssign();
  const navigate = useNavigate();
  const start = () =>
    assign({
      implementation: teach.implementation,
      args: {
        [teach.port]: {
          from_slot: teach.fromSlot,
          to_slot: teach.toSlot,
          source: teach.source,
          target: teach.target,
        },
      },
      capture: false,
    }).then((task) => navigate(RekuestTask.linkBuilder(task.id)), reportErrorAs("Couldn't start teaching"));
  return (
    <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={start}>
      <GraduationCap className="mr-1 h-3 w-3" />
      Teach {teach.source} → {teach.target}
    </Button>
  );
};

export const RouteForecast = ({ forecast }: { forecast?: Forecast }) => {
  const held = (forecast?.routes ?? []).filter((route) => route.unmet.length > 0);
  if (held.length === 0) return null;

  return (
    <div className="flex flex-col gap-1 text-xs">
      {held.map((route) => (
        <div key={route.key} className="flex items-start gap-1.5 text-amber-600 dark:text-amber-400">
          <Route className="mt-0.5 h-3 w-3 shrink-0" />
          <div>
            <span className="font-medium">{route.key}</span>{" "}
            <span className="text-muted-foreground">
              ({route.mover}: {route.source} → {route.target}
              {route.multi ? `, ${route.usable}/${route.total} usable` : ""})
            </span>{" "}
            will hold: {route.unmet[0]}
            {route.unmet.length > 1 ? ` (+${route.unmet.length - 1} more)` : ""}
            {route.teach.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {route.teach.map((teach) => (
                  <TeachButton key={`${teach.mover}:${teach.fromSlot}:${teach.toSlot}`} teach={teach} />
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
