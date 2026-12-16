import { toPins, type ResolvedDependencyInput } from "@arkitektio/bsx/ports/dependencies/tree";
import {
  useImplementationSlotParamsQuery,
  useRouteForecastQuery,
  type RouteForecastQuery,
} from "@/rekuest/api/graphql";
import { Route } from "lucide-react";
import { useWatch, type Control, type FieldValues } from "react-hook-form";
import { toSlotBindings, type SlotBindings } from "./SlotParams";

const POLL_MS = 10_000;

type Forecast = RouteForecastQuery["dependencyTree"];

/**
 * The dry run of the form's pins and picked slots, apart from the tree bsx polls (a
 * server without routes refuses this alone): what each route will do, and what is wrong
 * with the picked slots.
 */
export const useRouteForecast = (
  implementation: { id: string; dependencies: readonly unknown[] } | null | undefined,
  control: Control<FieldValues>,
  slots: SlotBindings,
): Forecast | undefined => {
  const watched = useWatch({ control, name: "dependencies" }) as ResolvedDependencyInput[] | undefined;
  // Shared with the slot pickers (cached): nothing to forecast without dependencies or slot params.
  const params = useImplementationSlotParamsQuery({
    variables: { id: implementation?.id ?? "" },
    skip: !implementation,
  });
  const idle =
    !implementation ||
    (implementation.dependencies.length === 0 &&
      (!params.data || params.data.implementation.slotParams.length === 0));
  const { data } = useRouteForecastQuery({
    variables: {
      input: {
        implementation: implementation?.id ?? "",
        dependencies: toPins(watched),
        slotBindings: toSlotBindings(slots),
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
 * (untaught, stale, in the way) waits until a person sees to it. Never blocks the start.
 */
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
          </div>
        </div>
      ))}
    </div>
  );
};
