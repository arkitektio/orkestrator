import { useDialog } from "@/core/dialogs/registry";
import { PageLayout } from "@/core/layout/PageLayout";
import { RekuestAgent } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/core/ui/collapsible";
import { ErrorNote } from "@/core/ui/error-note";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { Textarea } from "@/core/ui/textarea";
import { ChevronRight, Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Ordering, ThingsDocument, useCreateSlotMutation, useCreateThingMutation, useSpacesQuery } from "../api/graphql";
import { REKUEST_HELP } from "../help";

/** The Select's value for "in no room yet" (a Radix item cannot have an empty value). */
const NOWHERE = "nowhere";

/** Millimeters typed as "80 x 30 x 100" → meters, or null when not three numbers. */
const boxOf = (text: string) => {
  const values = text
    .split(/[x×,\s]+/)
    .filter(Boolean)
    .map(Number);
  return values.length === 3 && values.every((value) => Number.isFinite(value) && value >= 0) ? values.map((value) => value / 1000) : null;
};

/** The room a new thing is in: one of the organization's, none yet, or a new one made on the spot. */
const SpacePicker = ({ value, onChange }: { value: string | null; onChange: (space: string | null) => void }) => {
  const { openDialog } = useDialog();
  const { data } = useSpacesQuery({ variables: { pagination: { limit: 500 }, ordering: [{ name: Ordering.Asc }] } });
  return (
    <div className="flex gap-2">
      <Select value={value ?? NOWHERE} onValueChange={(next) => onChange(next === NOWHERE ? null : next)}>
        <SelectTrigger id="thing-space" className="flex-1">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NOWHERE}>
            <span className="text-muted-foreground">In no space yet</span>
          </SelectItem>
          {data?.spaces.map((space) => (
            <SelectItem key={space.id} value={space.id}>
              {space.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button type="button" variant="outline" onClick={() => openDialog("createspace", { onCreated: (space) => onChange(space.id) })}>
        <Plus className="size-4" />
        New space
      </Button>
    </div>
  );
};

/**
 * Make a thing of the lab: what it is called and the space it is in. Where in the space is not
 * known yet: it is said later. The rest (a label, how to get another one, its size, its slots)
 * is folded away. `?space=` picks the space (a space page's New thing).
 */
const NewThingPage = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [create, { loading }] = useCreateThingMutation({ refetchQueries: [ThingsDocument] });
  const [createSlot] = useCreateSlotMutation();
  const [error, setError] = useState<unknown>(null);
  const [space, setSpace] = useState<string | null>(params.get("space"));
  const [form, setForm] = useState({ name: "", label: "", description: "", vendor: "", part: "", print: "", footprint: "", slots: "" });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  const badSize = !!form.footprint.trim() && !boxOf(form.footprint);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const source = form.vendor || form.print ? { vendor: form.vendor || null, part: form.part || null, print: form.print || null } : null;
    const slots = [...new Set(form.slots.split(",").map((name) => name.trim()).filter(Boolean))];
    try {
      const result = await create({
        variables: {
          input: {
            name: form.name.trim(),
            space,
            label: form.label.trim() || null,
            description: form.description.trim() || null,
            source,
            footprint: boxOf(form.footprint),
          },
        },
      });
      const thing = result.data?.createThing.id;
      if (!thing) return;
      for (const name of slots) await createSlot({ variables: { input: { thing, name } } });
      navigate(RekuestAgent.linkBuilder(thing));
    } catch (failure) {
      setError(failure);
    }
  };

  return (
    <PageLayout title="New thing" help={REKUEST_HELP.newThing}>
      <form onSubmit={(event) => void submit(event)} className="grid max-w-3xl grid-cols-2 gap-4 p-6">
        <div className="col-span-2 flex flex-col gap-1">
          <Label htmlFor="thing-name">Name</Label>
          <Input id="thing-name" autoFocus required value={form.name} onChange={set("name")} placeholder="Vibratome 2" />
        </div>
        <div className="col-span-2 flex flex-col gap-1">
          <Label htmlFor="thing-space">Space</Label>
          <SpacePicker value={space} onChange={setSpace} />
          <p className="text-xs text-muted-foreground">Where in the space it stands is not known yet: say it later, in a 3D view or with its Place action.</p>
        </div>

        <Collapsible className="group col-span-2 flex flex-col gap-4">
          <CollapsibleTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className="-ml-2 self-start text-muted-foreground">
              <ChevronRight className="size-4 transition-transform group-data-[state=open]:rotate-90" />
              More about it
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor="thing-label">Label</Label>
              <Input id="thing-label" value={form.label} onChange={set("label")} placeholder="vibratome" />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="thing-slots">Slots</Label>
              <Input id="thing-slots" value={form.slots} onChange={set("slots")} placeholder="1, 2, 3" />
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
            <div className="flex flex-col gap-1">
              <Label htmlFor="thing-print">Print from</Label>
              <Input id="thing-print" value={form.print} onChange={set("print")} placeholder="https://… or sha256:…" />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="thing-footprint">Size (mm)</Label>
              <Input id="thing-footprint" value={form.footprint} onChange={set("footprint")} placeholder="80 × 30 × 100" aria-invalid={badSize} />
            </div>
          </CollapsibleContent>
        </Collapsible>

        <ErrorNote className="col-span-2" error={error} title="Couldn't create the thing" />
        <div className="col-span-2 flex gap-2">
          <Button type="submit" disabled={loading || !form.name.trim() || badSize}>
            Create
          </Button>
          <Button type="button" variant="ghost" onClick={() => navigate(-1)}>
            Cancel
          </Button>
        </div>
      </form>
    </PageLayout>
  );
};

export default NewThingPage;
