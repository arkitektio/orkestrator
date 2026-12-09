import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { ChoicesField } from "@/core/forms/ChoicesField";
import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { ErrorNote } from "@/core/ui/error-note";
import { Form } from "@/core/ui/form";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { useEffect, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { MikroStorage } from "@/core/linkers";
import {
  type ListStorageFragment,
  useCreateStorageMutation,
  useCreateStorageTypeMutation,
  useGetStorageQuery,
  useGetStorageTypesQuery,
  useMoveStorageMutation,
  useUpdateStorageMutation,
} from "../../api/graphql";
import { SlotGrid, type SlotRef } from "../../components/storage/SlotGrid";
import { layoutText, pathText } from "../../components/storage/storageFacts";
import { useStorageSearch } from "../../components/storage/useStorageSearch";
import { conditionsInputOf, LayoutAndConditionsFields, layoutInputOf, type LayoutValues, layoutValuesOf } from "./StorageFields";

const REFRESH = ["GetStorages", "GetStorage", "StorageOptions"];

type StorageValues = LayoutValues & { name: string; description: string; type: string | null };

/** "Rack 3, slot 2" for where a new one goes; "the top" without a parent. */
const WhereNote = ({ parent, slot }: { parent?: string; slot?: SlotRef }) => {
  const { data } = useGetStorageQuery({ variables: { id: parent ?? "" }, skip: !parent });
  if (!parent) return null;
  const label = slot && data?.storage.slots.find((s) => s.slot.row === slot.row && s.slot.column === slot.column && (s.slot.level ?? 0) === (slot.level ?? 0))?.slot.label;
  return (
    <p className="text-sm text-muted-foreground">
      In {data ? pathText(data.storage.path) : "…"}
      {label && <> · {label}</>}
    </p>
  );
};

/**
 * A new storage: a freezer, a rack, a box. In `parent` (at `parentSlot` when
 * that one has slots), or at the top of the tree. A type fills in its slots
 * and how it is kept, which can still be changed here.
 */
export const CreateStorageForm = ({ parent, parentSlot }: { parent?: string; parentSlot?: SlotRef }) => {
  const navigate = useNavigate();
  const form = useForm<StorageValues>({ defaultValues: { name: "", description: "", type: null, ...layoutValuesOf(null, null), slotted: !!parentSlot } });
  const types = useGetStorageTypesQuery({ variables: { pagination: { limit: 200 } } });
  const type = useWatch({ control: form.control, name: "type" });
  // A type picked fills in its slots and conditions; the fields stay the person's to change.
  const filled = useRef<string | null>(null);
  useEffect(() => {
    const picked = types.data?.storageTypes.find((t) => t.id === type);
    if (!picked || filled.current === picked.id) return;
    filled.current = picked.id;
    const values = layoutValuesOf(picked.layout, picked.conditions);
    (Object.keys(values) as (keyof LayoutValues)[]).forEach((key) => form.setValue(key, values[key] as never));
  }, [type, types.data, form]);

  const [create] = useCreateStorageMutation({ refetchQueries: REFRESH });
  const { submit, submitting } = useDialogSubmit(
    async (values: StorageValues) => {
      if (!values.name.trim()) throw new Error("Give it a name: Freezer −80 #2, Box 12.");
      const result = await create({
        variables: {
          input: {
            name: values.name.trim(),
            description: values.description.trim() || undefined,
            type: values.type || undefined,
            parent,
            parentSlot,
            layout: layoutInputOf(values),
            conditions: conditionsInputOf(values),
          },
        },
      });
      return result.data?.createStorage;
    },
    {
      errorTitle: "Couldn't make the storage",
      // Made at the top: open it, there is nothing on screen to see it in.
      onSuccess: (made) => made && !parent && navigate(MikroStorage.linkBuilder(made.id)),
    },
  );

  const typeOptions = (types.data?.storageTypes ?? []).map((t) => ({ value: t.id, label: t.name, description: layoutText(t.layout) }));
  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit((values) => submit(values))}>
        <DialogHeader>
          <DialogTitle>New storage</DialogTitle>
          <DialogDescription>A room, a freezer, a rack or a box: where things are kept.</DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          <WhereNote parent={parent} slot={parentSlot} />
          <StringField name="name" label="Name" placeholder="Freezer −80 #2" />
          {typeOptions.length > 0 && <ChoicesField name="type" label="From a type" options={typeOptions} description="Its slots and how it is kept are filled in." />}
          <LayoutAndConditionsFields />
          <StringField name="description" label="Description" placeholder="Room 2.14, left of the door" />
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Make it
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

const EditStorage = ({ storage }: { storage: ListStorageFragment }) => {
  const form = useForm<StorageValues>({
    defaultValues: { name: storage.name, description: storage.description ?? "", type: null, ...layoutValuesOf(storage.layout, storage.conditions) },
  });
  const [update] = useUpdateStorageMutation({ refetchQueries: REFRESH });
  const { submit, submitting } = useDialogSubmit(
    async (values: StorageValues) => {
      if (!values.name.trim()) throw new Error("Give it a name.");
      return update({
        variables: {
          input: {
            id: storage.id,
            name: values.name.trim(),
            description: values.description.trim(),
            layout: layoutInputOf(values),
            conditions: conditionsInputOf(values),
          },
        },
      });
    },
    { errorTitle: "Couldn't change the storage" },
  );
  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit((values) => submit(values))}>
        <DialogHeader>
          <DialogTitle>Edit {storage.name}</DialogTitle>
          <DialogDescription>Its name, its slots, how it is kept. Slots something sits in must stay.</DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          <StringField name="name" label="Name" />
          <LayoutAndConditionsFields />
          <StringField name="description" label="Description" />
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Save
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/** Rename a storage, or change its slots or how it is kept. */
export const EditStorageForm = ({ storage }: { storage: string }) => {
  const { data, error } = useGetStorageQuery({ variables: { id: storage } });
  if (!data)
    return (
      <DialogHeader>
        <DialogTitle>Edit storage</DialogTitle>
        {error ? <ErrorNote error={error} title="Couldn't load the storage" /> : <DialogDescription>Loading…</DialogDescription>}
      </DialogHeader>
    );
  return <EditStorage storage={data.storage} />;
};

/** A template for storage: "9×9 cryobox", "5-shelf rack". A storage made from it copies its slots and conditions. */
export const CreateStorageTypeForm = () => {
  const form = useForm<LayoutValues & { name: string; description: string }>({ defaultValues: { name: "", description: "", ...layoutValuesOf(null, null), slotted: true } });
  const [create] = useCreateStorageTypeMutation({ refetchQueries: ["GetStorageTypes"] });
  const { submit, submitting } = useDialogSubmit(
    async (values: LayoutValues & { name: string; description: string }) => {
      if (!values.name.trim()) throw new Error("Give it a name: 9×9 cryobox.");
      return create({
        variables: {
          input: { name: values.name.trim(), description: values.description.trim() || undefined, layout: layoutInputOf(values), conditions: conditionsInputOf(values) },
        },
      });
    },
    { errorTitle: "Couldn't make the type" },
  );
  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit((values) => submit(values))}>
        <DialogHeader>
          <DialogTitle>New storage type</DialogTitle>
          <DialogDescription>Describe a kind of box or rack once; each one made from it starts with its slots and how it is kept.</DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          <StringField name="name" label="Name" placeholder="9×9 cryobox" />
          <LayoutAndConditionsFields />
          <StringField name="description" label="Description" />
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Make it
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/** The slot to put something in, on the picked storage's grid; nothing to pick in one without slots. */
export const SlotPicker = ({ storage, picked, onPick }: { storage: string; picked: SlotRef | null; onPick: (slot: SlotRef) => void }) => {
  const { data, error } = useGetStorageQuery({ variables: { id: storage } });
  if (error) return <ErrorNote error={error} title="Couldn't load its slots" />;
  if (!data) return <p className="text-sm text-muted-foreground">Loading its slots…</p>;
  if (!data.storage.layout) return <p className="text-sm text-muted-foreground">{data.storage.name} has no slots: it goes in as it is.</p>;
  return <SlotGrid storage={data.storage} picked={picked} onPick={(slot) => onPick({ row: slot.row, column: slot.column, level: slot.level ?? undefined })} />;
};

type MoveValues = { parent: string | null; slot: SlotRef | null };

/** Move a storage into another (a box to another rack), at a slot when that one has slots; or to the top of the tree. */
export const MoveStorageForm = ({ storage }: { storage: string }) => {
  const form = useForm<MoveValues>({ defaultValues: { parent: null, slot: null } });
  const parent = useWatch({ control: form.control, name: "parent" });
  const slot = useWatch({ control: form.control, name: "slot" });
  // A slot belongs to the storage it was picked in.
  useEffect(() => form.setValue("slot", null), [parent, form]);
  const searchStorages = useStorageSearch();
  const [move] = useMoveStorageMutation({ refetchQueries: REFRESH });
  const { submit, submitting } = useDialogSubmit(
    async (values: MoveValues) => move({ variables: { input: { id: storage, parent: values.parent || undefined, slot: values.parent ? values.slot ?? undefined : undefined } } }),
    { errorTitle: "Couldn't move the storage" },
  );
  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit((values) => submit(values))}>
        <DialogHeader>
          <DialogTitle>Move storage</DialogTitle>
          <DialogDescription>Into another storage, or leave it empty for the top of the tree. What it holds moves with it.</DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          <GraphQLSearchField name="parent" label="Into" placeholder="The top of the tree" searchQuery={searchStorages} />
          {parent && <SlotPicker key={parent} storage={parent} picked={slot} onPick={(next) => form.setValue("slot", next)} />}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Move
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};
