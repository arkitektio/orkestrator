import type { ModuleServices } from "@/core/connection/arkitekt/host";
import { toast } from "@/core/notify";
import { buildDeleteAction } from "@/core/smart/localactions/builders/deleteAction";
import type { Action } from "@/core/smart/localactions/LocalActionProvider";
import { FolderInput, PackageMinus, PackagePlus, Pencil, Plus } from "lucide-react";
import {
  DeleteStorageDocument,
  GetStoragesDocument,
  type GetStoragesQuery,
  type GetStoragesQueryVariables,
  PlaceEntityDocument,
  type PlaceEntityMutation,
  type PlaceEntityMutationVariables,
  RemoveFromStorageDocument,
  type RemoveFromStorageMutation,
  type RemoveFromStorageMutationVariables,
} from "./api/graphql";

type MikroAction = Action<ModuleServices<"mikro">>;

const REFRESH = ["GetStorage", "GetStorages", "GetEntityStorage", "StorageOptions"];

const entitiesOf = (items: readonly { identifier: string; id: string }[] | undefined) =>
  (items ?? []).filter((item) => item.identifier === "@mikro/entity").map((item) => item.id);

/** Storage (where things are kept) and putting entities away: spread into `MIKRO_ACTIONS`. */
export const STORAGE_ACTIONS: Record<string, MikroAction> = {
  "put-away": {
    title: "Put Away…",
    description: "In a freezer, a box, a slot: where it is kept from now on",
    icon: PackagePlus,
    conditions: [{ type: "identifier", identifier: "@mikro/entity" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [entity] = entitiesOf(state.left);
      if (!entity) throw new Error("What should be put away?");
      dialog.openDialog("placeentity", { entity });
    },
  },
  "take-out-of-storage": {
    title: "Take Out of Storage",
    description: "It is no longer kept anywhere (used up, thrown away); where it was stays in its history",
    icon: PackageMinus,
    conditions: [{ type: "identifier", identifier: "@mikro/entity" }, { type: "nopartner" }],
    execute: async ({ state, services, confirm }) => {
      const entities = entitiesOf(state.left);
      if (entities.length === 0) throw new Error("What should be taken out?");
      const confirmed = await confirm({
        title: entities.length === 1 ? "Take it out of storage?" : `Take ${entities.length} out of storage?`,
        description: "Where it was is kept in its history.",
        confirmLabel: "Take out",
      });
      if (!confirmed) return;
      const client = services.mikro.client;
      for (const entity of entities) {
        await client.mutate<RemoveFromStorageMutation, RemoveFromStorageMutationVariables>({
          mutation: RemoveFromStorageDocument,
          variables: { input: { entity } },
        });
      }
      await client.refetchQueries({ include: REFRESH });
      // The menu closes on a page that may not show where it was.
      toast.success(entities.length === 1 ? "Taken out of storage" : `${entities.length} taken out of storage`);
    },
  },
  // Entities dropped onto a storage are put away in it: straight in where there are no slots, by slot where there are.
  "drop-put-away-here": {
    title: "Put Away Here",
    description: "Keep the dropped entities in this storage",
    icon: PackagePlus,
    conditions: [{ type: "identifier", identifier: "@mikro/storage" }, { type: "partner", partner: "@mikro/entity" }],
    execute: async ({ state, services, dialog }) => {
      const storage = state.left.find((item) => item.identifier === "@mikro/storage");
      const entities = entitiesOf(state.right);
      if (!storage || entities.length === 0) throw new Error("Drop entities onto a storage");
      const client = services.mikro.client;
      const { data } = await client.query<GetStoragesQuery, GetStoragesQueryVariables>({
        query: GetStoragesDocument,
        variables: { filters: { ids: [storage.id] }, pagination: { limit: 1 } },
      });
      const slotted = !!data.storages[0]?.layout;
      if (slotted) {
        // Each needs its slot: one is asked for; several are, one at a time, from their own menus.
        if (entities.length > 1) throw new Error("A storage with slots takes one at a time: drop them one by one to pick each one's slot.");
        dialog.openDialog("placeentity", { entity: entities[0]!, storage: storage.id });
        return;
      }
      for (const entity of entities) {
        await client.mutate<PlaceEntityMutation, PlaceEntityMutationVariables>({
          mutation: PlaceEntityDocument,
          variables: { input: { entity, storage: storage.id } },
        });
      }
      await client.refetchQueries({ include: REFRESH });
    },
  },
  "new-storage-inside": {
    title: "New Storage Inside…",
    description: "A rack in this freezer, a box in this rack",
    icon: Plus,
    conditions: [{ type: "identifier", identifier: "@mikro/storage" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [storage] = state.left;
      if (!storage) throw new Error("Which storage?");
      dialog.openDialog("createstorage", { parent: storage.id });
    },
  },
  "edit-storage": {
    title: "Edit Storage…",
    description: "Its name, its slots, how it is kept",
    icon: Pencil,
    conditions: [{ type: "identifier", identifier: "@mikro/storage" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [storage] = state.left;
      if (!storage) throw new Error("Which storage?");
      dialog.openDialog("editstorage", { storage: storage.id });
    },
  },
  "move-storage": {
    title: "Move Storage…",
    description: "Into another storage (a box to another rack), with all it holds",
    icon: FolderInput,
    conditions: [{ type: "identifier", identifier: "@mikro/storage" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [storage] = state.left;
      if (!storage) throw new Error("Which storage?");
      dialog.openDialog("movestorage", { storage: storage.id });
    },
  },
  "delete-storage": buildDeleteAction<ModuleServices<"mikro">>({
    title: "Delete Storage",
    identifier: "@mikro/storage",
    description: "Delete the storage. Refused while it holds anything, storages included",
    service: "mikro",
    typename: "Storage",
    mutation: DeleteStorageDocument,
  }),
};
