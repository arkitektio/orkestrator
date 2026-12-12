import { useDialog } from "@/core/dialogs/registry";
import { MikroStorage } from "@/core/linkers";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { ChevronRight, PackageMinus, PackagePlus } from "lucide-react";
import { Fragment } from "react";
import { type StorageConditionsFragment, type StoragePlacementFragment, useGetEntityStorageQuery, useRemoveFromStorageMutation } from "../../api/graphql";
import { Chip, Panel, When } from "../knowledge/parts";
import { conditionsText, placeText } from "./storageFacts";

/** "Freezer › Rack 3 › Box 12", each a link, and its slot. */
export const Place = ({ placement }: { placement: StoragePlacementFragment }) => (
  <span className="flex flex-wrap items-center gap-1">
    {placement.storage.path.map((storage, index) => (
      <Fragment key={storage.id}>
        {index > 0 && <ChevronRight className="size-3 text-muted-foreground" />}
        <MikroStorage.DetailLink object={storage} className="hover:underline">
          {storage.name}
        </MikroStorage.DetailLink>
      </Fragment>
    ))}
    {placement.slot && <Chip className="ml-1 font-mono">{placement.slot.label}</Chip>}
  </span>
);

/**
 * Where an entity is kept: its place now (each storage a link, its slot), how
 * its kind says to keep it, and where it was before. Shown when it is stored,
 * was stored, or its kind is (`storable`); otherwise nothing.
 */
export const EntityStorage = ({ entity, storable }: { entity: string; storable?: StorageConditionsFragment | null | false }) => {
  const { openDialog } = useDialog();
  const { data } = useGetEntityStorageQuery({ variables: { id: entity } });
  const [remove, { loading: removing }] = useRemoveFromStorageMutation({ refetchQueries: ["GetEntityStorage", "GetStorage", "GetStorages"] });
  const current = data?.entity.placement;
  const earlier = (data?.entity.placements ?? []).filter((placement) => !placement.current);
  if (!data || (!current && earlier.length === 0 && storable === false)) return null;
  const how = storable ? conditionsText(storable) : undefined;
  const putAway = () => openDialog("placeentity", { entity });

  return (
    <Panel
      title="Stored"
      actions={
        <>
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={putAway}>
            <PackagePlus className="mr-1 h-3 w-3" /> {current ? "Move" : "Put away"}
          </Button>
          {current && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              disabled={removing}
              onClick={() => remove({ variables: { input: { entity } } }).catch(reportErrorAs("Couldn't take it out of storage"))}
            >
              <PackageMinus className="mr-1 h-3 w-3" /> Take out
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-2 text-sm">
        {current ? (
          <>
            <Place placement={current} />
            <span className="text-xs text-muted-foreground">
              Since <When at={current.placedAt} />
              {current.note && <> · {current.note}</>}
            </span>
          </>
        ) : (
          <span className="text-muted-foreground">Not put away anywhere.</span>
        )}
        {how && <span className="text-xs text-muted-foreground">Keep at {how}</span>}
        {earlier.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground">Where it was before · {earlier.length}</summary>
            <ul className="mt-1.5 flex flex-col gap-1">
              {earlier.map((placement) => (
                <li key={placement.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span>{placeText(placement)}</span>
                  <span className="text-muted-foreground">
                    <When at={placement.placedAt} /> to {placement.removedAt ? <When at={placement.removedAt} /> : "now"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </Panel>
  );
};

/**
 * Where it is kept, as a phrase in the entity page's header: "in Freezer ›
 * Box 3 · A1", with Move and Take out on hover; "Put away" when its kind is
 * kept somewhere and it is not yet. Where it was before is the timeline's.
 */
export const EntityPlaceLine = ({
  entity,
  storable,
  prefix,
}: {
  entity: string;
  storable?: StorageConditionsFragment | null | false;
  /** Before it, only when it shows: the "·" of a line of facts. */
  prefix?: string;
}) => {
  const { openDialog } = useDialog();
  const { data } = useGetEntityStorageQuery({ variables: { id: entity } });
  const [remove, { loading: removing }] = useRemoveFromStorageMutation({ refetchQueries: ["GetEntityStorage", "GetStorage", "GetStorages"] });
  const current = data?.entity.placement;
  if (!data || (!current && storable === false)) return null;
  const how = storable ? conditionsText(storable) : undefined;
  const putAway = () => openDialog("placeentity", { entity });
  if (!current) {
    return (
      <span className="inline-flex items-center gap-1.5">
        {prefix}
        <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={putAway} title={how ? `Keep at ${how}` : undefined}>
          <PackagePlus className="size-3" /> Put away
        </button>
      </span>
    );
  }
  return (
    <span className="group/place inline-flex flex-wrap items-center gap-1" title={how ? `Keep at ${how}` : undefined}>
      {prefix && <span className="mr-0.5">{prefix}</span>}
      in
      <span className="text-foreground">
        <Place placement={current} />
      </span>
      <span className="inline-flex items-center gap-0.5 opacity-0 transition-opacity group-hover/place:opacity-100 focus-within:opacity-100">
        <Button variant="ghost" size="icon" className="size-5" title="Move" aria-label="Move" onClick={putAway}>
          <PackagePlus className="size-3" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-5"
          title="Take out"
          aria-label="Take out"
          disabled={removing}
          onClick={() => remove({ variables: { input: { entity } } }).catch(reportErrorAs("Couldn't take it out of storage"))}
        >
          <PackageMinus className="size-3" />
        </Button>
      </span>
    </span>
  );
};

/**
 * Where it is kept right now, for a sidebar (a dataset's Knowledge tab, about
 * what it measures): its storage path and slot, and since when. Nothing while
 * it is kept nowhere.
 */
export const EntityStoredAt = ({ entity }: { entity: string }) => {
  const { data } = useGetEntityStorageQuery({ variables: { id: entity } });
  const current = data?.entity.placement;
  if (!current) return null;
  return (
    <Panel title="Stored">
      <div className="flex flex-col gap-1 text-sm">
        <Place placement={current} />
        <span className="text-xs text-muted-foreground">
          Since <When at={current.placedAt} />
          {current.note && <> · {current.note}</>}
        </span>
      </div>
    </Panel>
  );
};
