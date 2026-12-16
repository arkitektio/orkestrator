import { RekuestAgent } from "@/core/linkers";
import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { PageLayout } from "@/core/layout/PageLayout";
import { reportErrorAs, toast } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { CARD_FRAME_SIZE, CardFrame, type CardFact } from "@/core/ui/card-frame";
import { FilterPicker } from "@/core/ui/filter-bar";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { Textarea } from "@/core/ui/textarea";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { cn } from "@/core/util/utils";
import { Box, LayoutGrid, Plus, Printer, Ruler, ShoppingCart, Tag, Users } from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import {
  type ThingAgentFragment,
  type ThingSlotFragment,
  ThingsDocument,
  useCreateSlotMutation,
  useCreateThingMutation,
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
  const facts: CardFact[] = [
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

/** Millimeters typed as "80 x 30 x 100" → meters, or null when not three numbers. */
const boxOf = (text: string) => {
  const values = text
    .split(/[x×,\s]+/)
    .filter(Boolean)
    .map(Number);
  return values.length === 3 && values.every((value) => Number.isFinite(value) && value >= 0) ? values.map((value) => value / 1000) : null;
};

/** A new thing: a name, a label to filter by, how to get another one, its size and its slots. */
const NewThing = ({ onDone, refetch }: { onDone: () => void; refetch: () => Promise<unknown> }) => {
  const [create, { loading }] = useCreateThingMutation({ refetchQueries: [ThingsDocument] });
  const [createSlot] = useCreateSlotMutation();
  const [form, setForm] = useState({ name: "", label: "", description: "", vendor: "", part: "", print: "", footprint: "", slots: "" });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const source = form.vendor || form.print ? { vendor: form.vendor || null, part: form.part || null, print: form.print || null } : null;
    const footprint = boxOf(form.footprint);
    const slots = [...new Set(form.slots.split(",").map((name) => name.trim()).filter(Boolean))];
    void create({
      variables: {
        input: { name: form.name.trim(), label: form.label.trim() || null, description: form.description.trim() || null, source, footprint },
      },
    })
      .then(async (result) => {
        const thing = result.data?.createThing.id;
        if (thing) for (const name of slots) await createSlot({ variables: { input: { thing, name } } });
        if (slots.length) await refetch();
        toast.success(`${form.name} is a thing now`);
        onDone();
      })
      .catch(reportErrorAs("Couldn't create the thing"));
  };
  return (
    <form onSubmit={submit} className="grid max-w-2xl grid-cols-2 gap-3 rounded-md border p-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor="thing-name">Name</Label>
        <Input id="thing-name" required value={form.name} onChange={set("name")} placeholder="Vibratome 2" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="thing-label">Label</Label>
        <Input id="thing-label" value={form.label} onChange={set("label")} placeholder="vibratome" />
      </div>
      <div className="col-span-2 flex flex-col gap-1">
        <Label htmlFor="thing-description">Description</Label>
        <Textarea id="thing-description" rows={2} value={form.description} onChange={set("description")} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="thing-vendor">Vendor</Label>
        <Input id="thing-vendor" value={form.vendor} onChange={set("vendor")} placeholder="Leica" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="thing-part">Part</Label>
        <Input id="thing-part" value={form.part} onChange={set("part")} placeholder="VT1200 S" />
      </div>
      <div className="col-span-2 flex flex-col gap-1">
        <Label htmlFor="thing-print">Print from</Label>
        <Input id="thing-print" value={form.print} onChange={set("print")} placeholder="https://… or sha256:…" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="thing-footprint">Size (mm)</Label>
        <Input
          id="thing-footprint"
          value={form.footprint}
          onChange={set("footprint")}
          placeholder="80 × 30 × 100"
          aria-invalid={!!form.footprint.trim() && !boxOf(form.footprint)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="thing-slots">Slots</Label>
        <Input id="thing-slots" value={form.slots} onChange={set("slots")} placeholder="1, 2, 3" />
      </div>
      <div className="col-span-2 flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={loading || !form.name.trim()}>
          Create
        </Button>
      </div>
    </form>
  );
};

/**
 * The physical things of the lab (agents of kind THING): what can be booked, carried and
 * placed. A label groups them ('holder'); pickers for a declared thing filter by it.
 */
const ThingsPage = () => {
  const [label, setLabel] = useQueryState("label", parseAsString);
  const [adding, setAdding] = useState(false);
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
          <Button size="sm" variant="outline" className="h-8" onClick={() => setAdding(true)} disabled={adding}>
            <Plus className="mr-1 size-4" />
            New thing
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 p-3">
        {adding && <NewThing onDone={() => setAdding(false)} refetch={refetch} />}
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
