import { MikroStorage } from "@/core/linkers";
import type { DisplayWidgetProps } from "@/core/smart/display/registry";
import { Refrigerator } from "lucide-react";
import { useGetStoragesQuery } from "../api/graphql";
import { fillText, pathText } from "../components/storage/storageFacts";

/** A storage on one line: where it is in the tree, and how full. */
export const StorageDisplay = ({ id }: DisplayWidgetProps) => {
  const { data } = useGetStoragesQuery({ variables: { filters: { ids: [id] }, pagination: { limit: 1 } } });
  const storage = data?.storages[0];
  if (!storage) return <div className="text-xs text-muted-foreground">Storage not found</div>;
  return (
    <MikroStorage.DetailLink object={storage} className="flex min-w-0 items-center gap-2">
      <Refrigerator className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate text-sm font-medium">{pathText(storage.path)}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{fillText(storage)}</span>
    </MikroStorage.DetailLink>
  );
};
