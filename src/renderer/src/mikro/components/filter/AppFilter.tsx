import { FilterPicker } from "@/core/ui/filter-bar";
import { AppWindow } from "lucide-react";
import { useMemo } from "react";
import { LineageNodeKind, useCreatedWithAppsQuery } from "../../api/graphql";

/**
 * Which app it was made with: the app of the client it was written through,
 * by a task or not (an upload names the app it came from), as mikro's
 * provenance record of its creation says. Offers what mikro says made
 * something here, most first:
 *
 * - without `kind`, the apps that made what the home page lists (its
 *   parentless data), for `RootFilter.app`;
 * - with `kind`, the apps that made any of that kind, for that list's
 *   `createdWithApp` (an analysis app derives datasets but makes no roots).
 *
 * The value is the app's identifier, so a link carries it.
 */
export const AppFilter = ({
  value,
  onChange,
  kind,
}: {
  value: string | null;
  onChange: (identifier: string | null) => void;
  kind?: LineageNodeKind;
}) => {
  const { data } = useCreatedWithAppsQuery({ variables: { kind }, fetchPolicy: "cache-and-network" });
  const options = useMemo(
    () =>
      (data?.createdWithApps ?? []).map((app) => ({
        value: app.identifier,
        label: `${app.identifier} · ${app.count}`,
      })),
    [data?.createdWithApps],
  );

  return (
    <FilterPicker
      icon={AppWindow}
      label="App"
      value={value}
      onChange={onChange}
      defaultLabel="Any app"
      options={options}
      heading="Made with"
      searchable={options.length > 7}
    />
  );
};
