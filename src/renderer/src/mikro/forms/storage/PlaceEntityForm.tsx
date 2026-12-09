import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useEntityOptionsLazyQuery, useGetStorageQuery, usePlaceEntityMutation } from "../../api/graphql";
import type { SlotRef } from "../../components/storage/SlotGrid";
import { pathText } from "../../components/storage/storageFacts";
import { useStorageSearch } from "../../components/storage/useStorageSearch";
import { SlotPicker } from "./StorageForms";

type Values = { entity: string | null; storage: string | null; slot: SlotRef | null; note: string };

/** "Box 12 · C4": a storage and slot given by the caller, said instead of asked. */
const Given = ({ storage, slot }: { storage: string; slot: SlotRef }) => {
  const { data } = useGetStorageQuery({ variables: { id: storage } });
  const label = data?.storage.slots.find((s) => s.slot.row === slot.row && s.slot.column === slot.column && (s.slot.level ?? 0) === (slot.level ?? 0))?.slot.label;
  return (
    <p className="text-sm">
      Into <span className="font-medium">{data ? pathText(data.storage.path) : "…"}</span>
      {label && <> · {label}</>}
    </p>
  );
};

/**
 * Put an entity away: in a storage, at a slot when it has slots. Where it was
 * is closed, so this is also a move. Opened from the entity (`entity`), from a
 * storage it was dropped on (`storage`), or from an empty slot (`storage` and
 * `slot`); what is given is not asked.
 */
export const PlaceEntityForm = ({ entity, storage, slot }: { entity?: string; storage?: string; slot?: SlotRef }) => {
  const form = useForm<Values>({ defaultValues: { entity: entity ?? null, storage: storage ?? null, slot: slot ?? null, note: "" } });
  const picked = useWatch({ control: form.control, name: "storage" });
  const pickedSlot = useWatch({ control: form.control, name: "slot" });
  // A slot belongs to the storage it was picked in: another storage starts without one.
  useEffect(() => {
    if (picked !== storage) form.setValue("slot", null);
  }, [picked, storage, form]);
  const [searchEntities] = useEntityOptionsLazyQuery();
  const searchStorages = useStorageSearch({ hasSpace: true });
  const [place] = usePlaceEntityMutation({ refetchQueries: ["GetStorage", "GetStorages", "GetEntityStorage", "StorageOptions"] });
  const { submit, submitting } = useDialogSubmit(
    async (values: Values) => {
      if (!values.entity) throw new Error("Pick what to put away.");
      if (!values.storage) throw new Error("Pick where it goes.");
      return place({ variables: { input: { entity: values.entity, storage: values.storage, slot: values.slot ?? undefined, note: values.note.trim() || undefined } } });
    },
    { errorTitle: "Couldn't put it away" },
  );
  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit((values) => submit(values))}>
        <DialogHeader>
          <DialogTitle>Put away</DialogTitle>
          <DialogDescription>Where it is kept now. Where it was before is kept in its history.</DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          {entity ? (
            <StructureDisplay identifier="@mikro/entity" id={entity} variant="inline" />
          ) : (
            <GraphQLSearchField name="entity" label="What" placeholder="Lot 2291, Slice 3" searchQuery={searchEntities} />
          )}
          {storage && slot ? (
            <Given storage={storage} slot={slot} />
          ) : (
            <>
              {!storage && <GraphQLSearchField name="storage" label="Where" placeholder="Box 12" searchQuery={searchStorages} />}
              {picked && (
                <SlotPicker
                  key={picked}
                  storage={picked}
                  picked={pickedSlot}
                  onPick={(next) => form.setValue("slot", next)}
                />
              )}
            </>
          )}
          <StringField name="note" label="Note" placeholder="Thawed once" />
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Put away
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};
