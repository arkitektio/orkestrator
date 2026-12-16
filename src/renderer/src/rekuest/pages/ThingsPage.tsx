import { RekuestAgent, RekuestSpace } from "@/core/linkers";
import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { PageLayout } from "@/core/layout/PageLayout";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { CARD_FRAME_SIZE, CardFrame, type CardFact } from "@/core/ui/card-frame";
import { FilterPicker } from "@/core/ui/filter-bar";
import { Input } from "@/core/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { cn } from "@/core/util/utils";
import { Box, LayoutGrid, MapPin, Plus, Printer, Ruler, ShoppingCart, Tag, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  type ThingAgentFragment,
  type ThingSlotFragment,
  ThingsDocument,
  useEmptySlotMutation,
  useFillSlotMutation,
  useThingsQuery,
} from "../api/graphql";
import { REKUEST_HELP } from "../help";

/** Meters as millimeters, for a box: "80 × 30 × 100 mm". */
const mm = (box: readonly number[]) => `${box.map((value) => Math.round(value * 1000)).join(" × ")} mm`;

/** What a slot takes: what seats in its box, what fits in it, or anything. */
const fitOf = (slot: ThingSlotFragment) =>
  !slot.extent
    ? "takes anything"
    : slot.seatTolerance != null
      ? `seats ${mm(slot.extent)} ± ${(slot.seatTolerance * 1000).toFixed(1)} mm`
      : `takes what fits in ${mm(slot.extent)}`;

/** What is in a slot: the things placed in it and the label filling it. One is right; more is flagged. */
const occupantsOf = (slot: ThingSlotFragment) => [...slot.placements.map((placement) => placement.agent.name), ...(slot.fill ? [slot.fill.label] : [])];

/** One slot of a thing: what is in it, flagged when crowded or a misfit; fill it with a label or empty it. */
const SlotChip = ({ slot }: { slot: ThingSlotFragment }) => {
  const [label, setLabel] = useState("");
  const [fill, { loading: filling }] = useFillSlotMutation({ refetchQueries: [ThingsDocument] });
  const [empty, { loading: emptying }] = useEmptySlotMutation({ refetchQueries: [ThingsDocument] });
  const occupants = occupantsOf(slot);
  const misfits = [...new Set(slot.placements.flatMap((placement) => placement.misfit))];
  const flagged = slot.crowded || misfits.length > 0;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(event) => event.stopPropagation()}
          className={cn(
            "rounded border px-1.5 py-0.5 text-xs",
            flagged ? "border-warning/60 bg-warning/15" : occupants.length ? "border-primary/40 bg-primary/10" : "border-dashed text-muted-foreground",
          )}
          title={flagged ? [slot.crowded ? "crowded" : null, ...misfits].filter(Boolean).join(", ") : undefined}
        >
          {slot.name}
          {occupants.length > 0 && <span className="text-muted-foreground">: {occupants.join(", ")}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="flex w-64 flex-col gap-2 text-sm" onClick={(event) => event.stopPropagation()}>
        <div className="font-medium">{slot.name}</div>
        <div className="text-xs text-muted-foreground">
          {[fitOf(slot), slot.declared ? "declared by its app" : null]
            .filter(Boolean)
            .join(" · ")}
        </div>
        {flagged && <div className="text-xs text-warning">{[slot.crowded ? "More than one occupant" : null, ...misfits].filter(Boolean).join(" · ")}</div>}
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void fill({ variables: { input: { slot: slot.id, label: label.trim() } } }).catch(reportErrorAs("Couldn't fill the slot"));
          }}
        >
          <Input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="tips" className="h-8" />
          <Button type="submit" size="sm" disabled={filling || !label.trim()}>
            Fill
          </Button>
        </form>
        {slot.fill && (
          <Button
            size="sm"
            variant="outline"
            disabled={emptying}
            onClick={() => void empty({ variables: { input: { slot: slot.id } } }).catch(reportErrorAs("Couldn't empty the slot"))}
          >
            Empty ({slot.fill.label})
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
};

/** A thing in the card frame: its label, how to get one, how many may book it at once. */
const ThingCard = ({ item }: { item: ThingAgentFragment }) => {
  const thing = item.thing;
  const placed = item.placements[0];
  const facts: CardFact[] = [
    ...(placed
      ? [
          {
            icon: MapPin,
            title: placed.affineMatrix ? "Space" : "Space (where in it is not known yet)",
            content: (
              <RekuestSpace.DetailLink object={placed.space} className="hover:underline" onClick={(event) => event.stopPropagation()}>
                {placed.space.name}
              </RekuestSpace.DetailLink>
            ),
          },
        ]
      : []),
    ...(thing?.label ? [{ icon: Tag, content: thing.label, title: "Label" }] : []),
    ...(thing?.source?.vendor
      ? [{ icon: ShoppingCart, content: [thing.source.vendor, thing.source.part].filter(Boolean).join(" · "), title: "Vendor" }]
      : []),
    ...(thing?.source?.print ? [{ icon: Printer, content: "Printed", title: thing.source.print }] : []),
    ...(thing?.footprint ? [{ icon: Ruler, content: mm(thing.footprint), title: "Footprint" }] : []),
    ...(item.slots.length
      ? [
          {
            icon: LayoutGrid,
            title: "Slots",
            content: (
              <span className="flex flex-wrap gap-1">
                {item.slots.map((slot) => (
                  <SlotChip key={slot.id} slot={slot} />
                ))}
              </span>
            ),
          },
        ]
      : []),
    ...(item.resource && item.resource.capacity > 1 ? [{ icon: Users, content: `${item.resource.capacity} at once`, title: "Capacity", at: "end" as const }] : []),
  ];
  return (
    <RekuestAgent.Smart object={item} className={CARD_FRAME_SIZE}>
      <CardFrame
        tone="brand"
        icon={Box}
        iconLabel="Thing"
        title={
          <RekuestAgent.DetailLink object={item} className="block min-w-0 truncate hover:underline">
            {item.name}
          </RekuestAgent.DetailLink>
        }
        facts={thing?.description ? [thing.description, ...facts] : facts}
        stacked
      />
    </RekuestAgent.Smart>
  );
};

/**
 * The physical things of the lab (agents of kind THING): what can be booked, carried and
 * placed. A label groups them ('holder'); pickers for a declared thing filter by it.
 */
const ThingsPage = () => {
  const [label, setLabel] = useQueryState("label", parseAsString);
  const navigate = useNavigate();
  const { data, previousData, error, refetch } = useThingsQuery({ variables: { label: label ?? undefined }, fetchPolicy: "cache-and-network" });
  const things = (data ?? previousData)?.agents;
  const labels = useMemo(
    () =>
      [...new Set([...(things ?? []).map((agent) => agent.thing?.label).filter((value): value is string => !!value), ...(label ? [label] : [])])].map(
        (value) => ({ value, label: value }),
      ),
    [things, label],
  );

  if (error && !things) return <QueryError error={error} onRetry={() => void refetch()} />;
  return (
    <PageLayout
      title="Things"
      help={REKUEST_HELP.things}
      pageActions={
        <>
          <FilterPicker icon={Tag} label="Label" defaultLabel="Any" value={label} onChange={setLabel} options={labels} />
          <Button size="sm" variant="outline" className="h-8" onClick={() => navigate("/rekuest/things/new")}>
            <Plus className="mr-1 size-4" />
            New thing
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 p-3">
        {things && things.length === 0 && <p className="text-sm text-muted-foreground">No things yet{label ? ` labelled ${label}` : ""}.</p>}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
          {things?.map((item) => (
            <ThingCard key={item.id} item={item} />
          ))}
        </div>
      </div>
    </PageLayout>
  );
};

export default ThingsPage;
