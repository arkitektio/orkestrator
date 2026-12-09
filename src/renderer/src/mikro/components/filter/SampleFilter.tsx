import { Button } from "@/core/ui/button";
import { DateTimeRangePicker } from "@/core/ui/date-time-range-picker";
import { FilterTrigger } from "@/core/ui/filter-bar";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { parseAsIsoDateTime, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { Droplet, FlaskConical, Microscope, RotateCcw } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import type { ChannelInput, EntityFilter, UnderwentInput } from "../../api/graphql";
import { useUrlPick } from "../knowledge/filters";
import { KindPicker, ProtocolPicker, StoragePicker } from "../knowledge/pickers";

/**
 * What the data is about, as `measuredArrayDatasets` asks it: the sample's history (what it
 * underwent, what was put on it, between when), where it is stored now, and what a channel
 * shows. "The volumes of what was stained with Alexa 488 before Friday and is in the
 * basement" is protocol + applied + before + stored in, under the Spec pill's VOLUME.
 *
 * Every hop is the server's: the sample is anything a dataset MEASURES, and everything it
 * is part of counts (a cell was stained because its slice was; a cell is where its slide
 * is). `applied` asks what the applied reagent *carries*, through any chain of BEARS, so
 * "Alexa 488" finds the secondary antibody conjugated with it. The channel facts are the
 * server's stored labelling; one resting on a column you are blind to is not offered.
 *
 * State lives in the URL under its own keys (never `after`/`before`: those are the list's
 * created-range). Each part is left off the query when unset.
 */
export type SamplePicks = {
  protocol: string | null;
  applied: string | null;
  after: Date | null;
  before: Date | null;
  storage: string | null;
  shows: string | null;
  fluorophore: string | null;
};

/**
 * The picks as server filters: `about` (an EntityFilter on what the data measures) and
 * `channel`. Each part is left off when unset, and so is `about`/`channel` as a whole --
 * either one present switches the list to `measuredArrayDatasets`.
 *
 * Exported for its test: `applied` must ask what the reagent *carries*, not its kind, or
 * "Alexa 488" would find the dye vial and never the conjugated antibody.
 */
export const sampleFilters = (
  picks: SamplePicks,
): { about?: EntityFilter; channel?: ChannelInput } => {
  const { protocol, applied, after, before, storage, shows, fluorophore } = picks;
  const underwent: UnderwentInput | undefined =
    protocol || applied || after || before
      ? {
          ...(protocol ? { protocol } : {}),
          ...(applied ? { applied: { carries: applied } } : {}),
          ...(after ? { after: after.toISOString() } : {}),
          ...(before ? { before: before.toISOString() } : {}),
        }
      : undefined;
  const about: EntityFilter | undefined =
    underwent || storage
      ? {
          ...(underwent ? { underwent } : {}),
          // Deep: a freezer holds what its racks and boxes hold.
          ...(storage ? { storedIn: { storage, deep: true } } : {}),
        }
      : undefined;
  const channel: ChannelInput | undefined =
    shows || fluorophore
      ? { ...(shows ? { shows } : {}), ...(fluorophore ? { fluorophore } : {}) }
      : undefined;
  return { ...(about ? { about } : {}), ...(channel ? { channel } : {}) };
};

export const useSampleFilter = () => {
  const protocol = useUrlPick("treated");
  const applied = useUrlPick("applied");
  const storage = useUrlPick("storedIn");
  const shows = useUrlPick("shows");
  const fluorophore = useUrlPick("fluorophore");
  const [after, setAfter] = useQueryState("treatedAfter", parseAsIsoDateTime);
  const [before, setBefore] = useQueryState("treatedBefore", parseAsIsoDateTime);
  // The range picker keeps its own range; remount it when Reset clears it.
  const [pickerKey, setPickerKey] = useState(0);

  const sampleCount = [protocol.active, applied.active, !!after || !!before, storage.active].filter(
    Boolean,
  ).length;
  const channelCount = [shows.active, fluorophore.active].filter(Boolean).length;
  const active = sampleCount + channelCount > 0;

  const { about, channel } = useMemo(
    () =>
      sampleFilters({
        protocol: protocol.value,
        applied: applied.value,
        after,
        before,
        storage: storage.value,
        shows: shows.value,
        fluorophore: fluorophore.value,
      }),
    [protocol.value, applied.value, after, before, storage.value, shows.value, fluorophore.value],
  );

  const clear = () => {
    [protocol, applied, storage, shows, fluorophore].forEach((pick) => pick.clear());
    setAfter(null);
    setBefore(null);
    setPickerKey((key) => key + 1);
  };

  const section = (title: string, children: ReactNode) => (
    <div className="flex flex-col gap-2">
      <div className="text-xs font-medium text-muted-foreground">{title}</div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );

  const pill = (
    <Popover>
      <PopoverTrigger asChild>
        <FilterTrigger active={active} icon={FlaskConical} aria-label="Sample">
          {active
            ? [
                sampleCount ? `Sample · ${sampleCount}` : null,
                channelCount ? `Channel · ${channelCount}` : null,
              ]
                .filter(Boolean)
                .join(", ")
            : "Any sample"}
        </FilterTrigger>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-[26rem] flex-col gap-4">
        {section(
          "What the sample underwent",
          <>
            <ProtocolPicker pick={protocol} defaultLabel="Any protocol" />
            <KindPicker
              pick={applied}
              label="Applied, carrying"
              defaultLabel="Anything applied"
              icon={Droplet}
            />
            <DateTimeRangePicker
              key={pickerKey}
              align="start"
              initialDateFrom={after || undefined}
              initialDateTo={before || undefined}
              onUpdate={({ range }) => {
                void setAfter(range.from || null);
                void setBefore(range.to || null);
              }}
            />
          </>,
        )}
        {section("Where it is now", <StoragePicker pick={storage} />)}
        {section(
          "What a channel shows",
          <>
            <KindPicker pick={shows} label="Shows" defaultLabel="Shows anything" icon={Microscope} />
            <KindPicker
              pick={fluorophore}
              label="Fluorophore"
              defaultLabel="Any fluorophore"
              icon={Droplet}
            />
          </>,
        )}
        {active && (
          <Button type="button" variant="ghost" size="sm" className="justify-start" onClick={clear}>
            <RotateCcw className="mr-2 h-4 w-4" />
            Reset
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );

  return { about, channel, active, clear, pill };
};
