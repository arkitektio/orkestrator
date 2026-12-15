import { MikroSetup } from "@/core/linkers";
import type { DisplayWidgetProps } from "@/core/smart/display/registry";
import { Microscope } from "lucide-react";
import { useGetSetupsQuery } from "../api/graphql";

/** A setup on one line: its name and category. */
export const SetupDisplay = ({ id }: DisplayWidgetProps) => {
  const { data } = useGetSetupsQuery({ variables: { filters: { ids: [id] }, pagination: { limit: 1 } } });
  const setup = data?.setups[0];
  if (!setup) return <div className="text-xs text-muted-foreground">Setup not found</div>;
  return (
    <MikroSetup.DetailLink object={setup} className="flex min-w-0 items-center gap-2">
      <Microscope className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate text-sm font-medium">{setup.name}</span>
      {setup.category && <span className="shrink-0 text-xs text-muted-foreground">{setup.category}</span>}
    </MikroSetup.DetailLink>
  );
};
