import type { ModuleServices } from "@/core/connection/arkitekt/host";
import { buildDeleteAction } from "@/core/smart/localactions/builders/deleteAction";
import type { Action } from "@/core/smart/localactions/LocalActionProvider";
import { BrainCircuit, Briefcase, ClipboardPlus, Clock, Columns3, Database, History, Link2, ListTree, Network, Pencil, Pin, Plus, ScanLine, Sparkles, Tag, Trash2 } from "lucide-react";
import { CURATOR_ROLES } from "./components/entity/features";
import { kindDataLink, kindSchemaLink } from "./components/entity/links";
import { projectDesignLink } from "./components/project/links";
import { editProtocolLink } from "./components/protocol/links";
import {
  AddToProjectDocument,
  type AddToProjectMutation,
  type AddToProjectMutationVariables,
  ClaimAtlasStructureDocument,
  type ClaimAtlasStructureMutation,
  type ClaimAtlasStructureMutationVariables,
  ClassVerb,
  CreateClassMentionDocument,
  type CreateClassMentionMutation,
  type CreateClassMentionMutationVariables,
  CreateInstanceMentionDocument,
  type CreateInstanceMentionMutation,
  type CreateInstanceMentionMutationVariables,
  DeleteEntityDocument,
  DeleteEntityKindDocument,
  DeleteProjectDocument,
  DeleteProtocolDocument,
  DeleteScalarDatasetDocument,
  GetEntityKindDocument,
  GetEventDocument,
  type GetEventQuery,
  type GetEventQueryVariables,
  type GetEntityKindQuery,
  type GetEntityKindQueryVariables,
  GetProjectPinsDocument,
  type GetProjectPinsQuery,
  type GetProjectPinsQueryVariables,
  PinProjectDocument,
  type PinProjectMutation,
  type PinProjectMutationVariables,
  EntityGraphRootKind,
} from "./api/graphql";
import { classVerbOf, instanceVerbOf, MENTION_IDENTIFIERS, resolveSource, targetOf } from "./components/entity/mentionTargets";
import { preflightDeletes } from "./lib/deletion/preflight";
import { entityGraphLink } from "./components/entitygraph/entityGraph";
import type { GraphView } from "./components/entitygraph/pictures";
import { GRAPH_VIEWS } from "./components/entitygraph/views";
import { openEventEditor, openEventTime } from "./components/entity/eventEditing";

type MikroAction = Action<ModuleServices<"mikro">>;

/** Data acquired of a thing: what a measurement records. */
const MEASURABLE = ["@mikro/arraydataset", "@mikro/tabledataset", "@mikro/sparsedataset"];

/** Data a kind can be said of by dropping it: a whole container (LABELS) or a shape (CLASSIFIES). */
const CLASSIFIABLE = MENTION_IDENTIFIERS.filter((identifier) => identifier !== "@mikro/scalardataset");

/** Entities, kinds, protocols and scalars (RFC-13): spread into `MIKRO_ACTIONS`. */
/** "Open Lineage" / "Open Relations": one of the two graphs around an entity, an event or a project's members. */
const openGraph = (identifier: string, kind: EntityGraphRootKind, view: GraphView): MikroAction => ({
  title: view === "lineage" ? "Open Lineage" : "Open Relations",
  description: GRAPH_VIEWS[view].hint,
  icon: view === "lineage" ? History : Network,
  conditions: [{ type: "identifier", identifier }, { type: "nopartner" }],
  execute: async ({ state, navigate }) => {
    const [object] = state.left;
    if (!object) throw new Error("Graph of what?");
    navigate(entityGraphLink(kind, object.id, view));
  },
});

export const ENTITY_ACTIONS: Record<string, MikroAction> = {
  "register-in-atlas": {
    title: "Register in Atlas…",
    description: "Say which region of an atlas these datasets lie within",
    icon: BrainCircuit,
    conditions: [{ type: "identifier", identifier: "@mikro/arraydataset" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const datasets = state.left.filter((item) => item.identifier === "@mikro/arraydataset").map((item) => item.id);
      dialog.openDialog("registerinatlas", { datasets });
    },
  },
  // Datasets dropped onto a structure lie within it.
  "drop-register-in-atlas": {
    title: "Lies Within This Structure",
    description: "Register the dropped datasets within this atlas structure",
    icon: BrainCircuit,
    conditions: [{ type: "identifier", identifier: "@mikro/atlasstructure" }, { type: "pidentifier", identifier: "@mikro/arraydataset" }],
    execute: async ({ state, services }) => {
      const structure = state.left.find((item) => item.identifier === "@mikro/atlasstructure");
      if (!structure) throw new Error("Drop onto an atlas structure");
      const client = services.mikro.client;
      for (const item of state.right ?? []) {
        if (item.identifier !== "@mikro/arraydataset") continue;
        await client.mutate<ClaimAtlasStructureMutation, ClaimAtlasStructureMutationVariables>({
          mutation: ClaimAtlasStructureDocument,
          variables: { input: { dataset: item.id, structure: structure.id } },
        });
      }
      await client.refetchQueries({ include: ["GetAtlasStructureClaims", "GetDatasetAtlasClaims"] });
    },
  },
  "record-measurement": {
    title: "Record Measurement…",
    description: "Record when these datasets were acquired, and of what and where",
    icon: ScanLine,
    conditions: [{ type: "mixture", identifiers: MEASURABLE }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const targets = state.left.map((item) => targetOf(item.identifier, item.id)).filter((target) => target !== undefined);
      if (targets.length === 0) throw new Error("Record a measurement of what?");
      dialog.openDialog("recordmeasurement", { targets }, { size: "large" });
    },
  },
  "mention-entity": {
    title: "Link a Feature…",
    description: "Say which feature of which thing this data is about, or this shape is",
    icon: Link2,
    conditions: [{ type: "mixture", identifiers: MENTION_IDENTIFIERS }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [item] = state.left;
      const target = item && targetOf(item.identifier, item.id);
      if (!target) throw new Error("Mention from what?");
      dialog.openDialog("mentionentity", { target }, { size: "medium" });
    },
  },
  "classify-as": {
    title: "Shows Kind…",
    description: "Say which kind of thing this data (or one channel of it) shows, or which kind this shape is",
    icon: Tag,
    conditions: [{ type: "mixture", identifiers: CLASSIFIABLE }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [item] = state.left;
      const target = item && targetOf(item.identifier, item.id);
      if (!target) throw new Error("Classify what?");
      dialog.openDialog("classifyas", { target }, { size: "medium" });
    },
  },
  // Dropped onto an entity: each dataset or scalar measures it, each shape marks it.
  "drop-mention-entity": {
    title: "Mentions This Entity",
    description: "The dropped data measures this entity; dropped shapes mark it",
    icon: Link2,
    conditions: [{ type: "identifier", identifier: "@mikro/entity" }, { type: "pmixture", identifiers: MENTION_IDENTIFIERS }],
    execute: async ({ state, services }) => {
      const entity = state.left.find((item) => item.identifier === "@mikro/entity");
      if (!entity) throw new Error("Drop onto an entity");
      const client = services.mikro.client;
      for (const item of state.right ?? []) {
        const target = targetOf(item.identifier, item.id);
        if (!target) continue;
        const source = await resolveSource(client, target);
        await client.mutate<CreateInstanceMentionMutation, CreateInstanceMentionMutationVariables>({
          mutation: CreateInstanceMentionDocument,
          variables: { input: { verb: instanceVerbOf(target), entity: entity.id, source } },
        });
      }
      await client.refetchQueries({ include: ["GetEntity", "GetInstanceMentions"] });
    },
  },
  // Dropped onto a kind: a whole container shows it, a shape is one of it.
  "drop-classify": {
    title: "Shows This Kind",
    description: "The dropped data shows this kind; dropped shapes are classified as one",
    icon: Tag,
    conditions: [{ type: "identifier", identifier: "@mikro/entitykind" }, { type: "pmixture", identifiers: CLASSIFIABLE }],
    execute: async ({ state, services }) => {
      const kind = state.left.find((item) => item.identifier === "@mikro/entitykind");
      if (!kind) throw new Error("Drop onto a kind");
      const client = services.mikro.client;
      for (const item of state.right ?? []) {
        const target = targetOf(item.identifier, item.id);
        const verb = target && classVerbOf(target);
        if (!target || !verb) continue;
        const source = await resolveSource(client, target);
        await client.mutate<CreateClassMentionMutation, CreateClassMentionMutationVariables>({
          mutation: CreateClassMentionDocument,
          variables: { input: { verb: verb as ClassVerb, kind: kind.id, source } },
        });
      }
      await client.refetchQueries({ include: ["GetClassMentions"] });
    },
  },
  "record-entity-event": {
    title: "Record Event",
    description: "Note a protocol this took part in, and the reagents used",
    icon: ClipboardPlus,
    conditions: [{ type: "identifier", identifier: "@mikro/entity" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [entity] = state.left;
      if (!entity) throw new Error("Which entity?");
      dialog.openDialog("recordeventfor", { entity: entity.id });
    },
  },
  "open-entity-graph": openGraph("@mikro/entity", EntityGraphRootKind.Entity, "lineage"),
  "open-entity-relations": openGraph("@mikro/entity", EntityGraphRootKind.Entity, "relations"),
  "open-event-graph": openGraph("@mikro/event", EntityGraphRootKind.Event, "lineage"),
  "open-project-graph": openGraph("@mikro/project", EntityGraphRootKind.Project, "relations"),
  "open-project-lineage": openGraph("@mikro/project", EntityGraphRootKind.Project, "lineage"),
  "add-entity-relation": {
    title: "Add Relation",
    description: "How it stands to another, timelessly: synapses onto, littermate of, … (made from is an event)",
    icon: Link2,
    conditions: [{ type: "identifier", identifier: "@mikro/entity" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [entity] = state.left;
      if (!entity) throw new Error("Which entity?");
      dialog.openDialog("addrelation", { entity: entity.id });
    },
  },
  "record-protocol-event": {
    title: "Record Event",
    description: "Note one time this protocol was done",
    icon: ClipboardPlus,
    conditions: [{ type: "identifier", identifier: "@mikro/protocol" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [protocol] = state.left;
      if (!protocol) throw new Error("Which protocol?");
      dialog.openDialog("recordevent", { protocol: protocol.id }, { size: "large" });
    },
  },
  "new-entity-of-kind": {
    title: "New Entity",
    description: "Make a thing of this kind",
    icon: Plus,
    conditions: [{ type: "identifier", identifier: "@mikro/entitykind" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [kind] = state.left;
      if (!kind) throw new Error("Which kind?");
      dialog.openDialog("createmikroentity", { kind: kind.id }, { size: "medium" });
    },
  },
  "add-kind-feature": {
    title: "Add Feature…",
    description: "Declare a new part of this kind links can name: a soma, an AIS start",
    icon: Plus,
    roles: CURATOR_ROLES,
    conditions: [{ type: "identifier", identifier: "@mikro/entitykind" }, { type: "nopartner" }],
    execute: async ({ state, dialog, services }) => {
      const [kind] = state.left;
      if (!kind) throw new Error("Which kind?");
      const { data } = await services.mikro.client.query<GetEntityKindQuery, GetEntityKindQueryVariables>({
        query: GetEntityKindDocument,
        variables: { id: kind.id },
      });
      dialog.openDialog("editkindfeatures", { kind: data.entityKind, adding: true });
    },
  },
  "edit-kind-features": {
    title: "Edit Features…",
    description: "Declare the parts of this kind links name: a soma, an AIS and its start",
    icon: ListTree,
    roles: CURATOR_ROLES,
    conditions: [{ type: "identifier", identifier: "@mikro/entitykind" }, { type: "nopartner" }],
    execute: async ({ state, dialog, services }) => {
      const [kind] = state.left;
      if (!kind) throw new Error("Which kind?");
      const { data } = await services.mikro.client.query<GetEntityKindQuery, GetEntityKindQueryVariables>({
        query: GetEntityKindDocument,
        variables: { id: kind.id },
      });
      dialog.openDialog("editkindfeatures", { kind: data.entityKind });
    },
  },
  "edit-kind-schema": {
    title: "Edit Schema",
    description: "The columns its entities record and what it does",
    icon: Columns3,
    conditions: [{ type: "identifier", identifier: "@mikro/entitykind" }, { type: "nopartner" }],
    execute: async ({ state, navigate }) => {
      const [kind] = state.left;
      if (!kind) throw new Error("Which kind?");
      navigate(kindSchemaLink(kind.id));
    },
  },
  "kind-data": {
    title: "Measured Data",
    description: "The data measuring something of this kind, newest first",
    icon: Database,
    conditions: [{ type: "identifier", identifier: "@mikro/entitykind" }, { type: "nopartner" }],
    execute: async ({ state, navigate }) => {
      const [kind] = state.left;
      if (!kind) throw new Error("Which kind?");
      navigate(kindDataLink(kind.id));
    },
  },
  "add-behaviour": {
    title: "Add Behaviour…",
    description: "Say what this kind binds, carries, or where it fluoresces",
    icon: Sparkles,
    conditions: [{ type: "identifier", identifier: "@mikro/entitykind" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [kind] = state.left;
      if (!kind) throw new Error("Which kind?");
      dialog.openDialog("addbehaviour", { kind: kind.id });
    },
  },
  "new-part": {
    title: "New Part",
    description: "Make a thing that is part of this one",
    icon: Plus,
    conditions: [{ type: "identifier", identifier: "@mikro/entity" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [entity] = state.left;
      if (!entity) throw new Error("Part of what?");
      dialog.openDialog("createmikroentity", { partOf: entity.id }, { size: "medium" });
    },
  },
  "add-to-project": {
    title: "Add to Project…",
    description: "Put these entities in a project; their parts come along",
    icon: Briefcase,
    conditions: [{ type: "identifier", identifier: "@mikro/entity" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const entities = state.left.filter((item) => item.identifier === "@mikro/entity").map((item) => item.id);
      dialog.openDialog("addtoproject", { entities }, { size: "medium" });
    },
  },
  "new-project-from-entities": {
    title: "New Project",
    description: "Start a project with these entities",
    icon: Briefcase,
    conditions: [{ type: "identifier", identifier: "@mikro/entity" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const entities = state.left.filter((item) => item.identifier === "@mikro/entity").map((item) => item.id);
      dialog.openDialog("createmikroproject", { entities });
    },
  },
  "pin-project": {
    title: "Pin / Unpin on Home",
    description: "Show the project on the Mikro home, or take it off",
    icon: Pin,
    conditions: [{ type: "identifier", identifier: "@mikro/project" }, { type: "nopartner" }],
    execute: async ({ state, services }) => {
      const ids = state.left.filter((item) => item.identifier === "@mikro/project").map((item) => item.id);
      // The menu knows the projects, not whether they are pinned.
      const { data } = await services.mikro.client.query<GetProjectPinsQuery, GetProjectPinsQueryVariables>({
        query: GetProjectPinsDocument,
        variables: { ids },
        fetchPolicy: "network-only",
      });
      for (const project of data.projects) {
        await services.mikro.client.mutate<PinProjectMutation, PinProjectMutationVariables>({
          mutation: PinProjectDocument,
          variables: { id: project.id, pin: !project.pinned },
        });
      }
      await services.mikro.client.refetchQueries({ include: ["GetProjects", "GetProject"] });
    },
  },
  "design-project": {
    title: "Project Design…",
    description: "Its layout, its groups, who is kept blind",
    icon: Pencil,
    conditions: [{ type: "identifier", identifier: "@mikro/project" }, { type: "nopartner" }],
    execute: async ({ state, navigate }) => {
      const [project] = state.left;
      if (!project) throw new Error("Which project?");
      navigate(projectDesignLink(project.id));
    },
  },
  "edit-event": {
    title: "Edit Event…",
    description: "Change who took part, its values and its note: a measurement, a protocol step or an occurrence",
    icon: Pencil,
    conditions: [{ type: "identifier", identifier: "@mikro/event" }, { type: "nopartner" }],
    execute: async ({ state, dialog, services }) => {
      const [event] = state.left;
      if (!event) throw new Error("Which event?");
      const { data } = await services.mikro.client.query<GetEventQuery, GetEventQueryVariables>({ query: GetEventDocument, variables: { id: event.id } });
      openEventEditor(dialog, data.event);
    },
  },
  "change-event-time": {
    title: "Change Time…",
    description: "Move it in time; the rest stays as it was and its history keeps the old time",
    icon: Clock,
    conditions: [{ type: "identifier", identifier: "@mikro/event" }, { type: "nopartner" }],
    execute: async ({ state, dialog, services }) => {
      const [event] = state.left;
      if (!event) throw new Error("Which event?");
      const { data } = await services.mikro.client.query<GetEventQuery, GetEventQueryVariables>({ query: GetEventDocument, variables: { id: event.id } });
      openEventTime(dialog, data.event);
    },
  },
  "delete-event": {
    title: "Delete Event…",
    description: "Take it off every timeline it is on; the data it made stays",
    icon: Trash2,
    conditions: [{ type: "identifier", identifier: "@mikro/event" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [event] = state.left;
      if (!event) throw new Error("Which event?");
      dialog.openDialog("deleteevent", { event: event.id }, { size: "small" });
    },
  },
  "edit-protocol": {
    title: "Edit Protocol…",
    description: "Change its steps, roles or parameters; recorded events keep their version",
    icon: Pencil,
    conditions: [{ type: "identifier", identifier: "@mikro/protocol" }, { type: "nopartner" }],
    execute: async ({ state, navigate }) => {
      const [protocol] = state.left;
      if (!protocol) throw new Error("Which protocol?");
      navigate(editProtocolLink(protocol.id));
    },
  },
  "name-instrument": {
    title: "Name Instrument…",
    description: "Give it the name your facility calls it by, or take the name away; its optics stay",
    icon: Pencil,
    conditions: [{ type: "identifier", identifier: "@mikro/instrument" }, { type: "nopartner" }],
    execute: async ({ state, dialog }) => {
      const [instrument] = state.left;
      if (!instrument) throw new Error("Which instrument?");
      dialog.openDialog("nameinstrument", { instrument: instrument.id });
    },
  },
  // Entities dropped onto a project join it.
  "drop-add-to-project": {
    title: "Add to This Project",
    description: "The dropped entities join the project, with their parts",
    icon: Briefcase,
    conditions: [{ type: "identifier", identifier: "@mikro/project" }, { type: "partner", partner: "@mikro/entity" }],
    execute: async ({ state, services }) => {
      const project = state.left.find((item) => item.identifier === "@mikro/project");
      const entities = (state.right ?? []).filter((item) => item.identifier === "@mikro/entity").map((item) => item.id);
      if (!project || entities.length === 0) throw new Error("Drop entities onto a project");
      await services.mikro.client.mutate<AddToProjectMutation, AddToProjectMutationVariables>({
        mutation: AddToProjectDocument,
        variables: { input: { project: project.id, entities } },
        refetchQueries: ["GetProject", "GetProjects", "GetEntity"],
      });
    },
  },
  "delete-project": buildDeleteAction<ModuleServices<"mikro">>({
    title: "Delete Project",
    identifier: "@mikro/project",
    description: "Delete the project. Its entities stay",
    service: "mikro",
    typename: "Project",
    mutation: DeleteProjectDocument,
  }),
  // Both go into the trash with what they take along (named first), restorable until purged.
  "delete-entity": buildDeleteAction<ModuleServices<"mikro">>({
    title: "Delete Entity",
    identifier: "@mikro/entity",
    description: "Move the entity to the trash, with its parts and what mentions them. Restorable from the trash",
    service: "mikro",
    typename: "Entity",
    mutation: DeleteEntityDocument,
    preflight: (client, ids) => preflightDeletes(client, "Entity", ids, "trash"),
    verb: { present: "Delete", past: "Deleted", reversible: true },
    along: { one: "what goes with it", many: "what goes with them" },
  }),
  "delete-entitykind": buildDeleteAction<ModuleServices<"mikro">>({
    title: "Delete Kind",
    identifier: "@mikro/entitykind",
    description: "Move the kind to the trash, with its entities and the labels of it. Restorable from the trash",
    service: "mikro",
    typename: "EntityKind",
    mutation: DeleteEntityKindDocument,
    preflight: (client, ids) => preflightDeletes(client, "EntityKind", ids, "trash"),
    verb: { present: "Delete", past: "Deleted", reversible: true },
    along: { one: "what goes with it", many: "what goes with them" },
  }),
  "delete-protocol": buildDeleteAction<ModuleServices<"mikro">>({
    title: "Delete Protocol",
    identifier: "@mikro/protocol",
    description: "Delete the protocol. Refused once an event cites it",
    service: "mikro",
    typename: "Protocol",
    mutation: DeleteProtocolDocument,
  }),
  "delete-scalardataset": buildDeleteAction<ModuleServices<"mikro">>({
    title: "Delete Scalar",
    identifier: "@mikro/scalardataset",
    description: "Delete the scalar and the mentions of it",
    service: "mikro",
    typename: "ScalarDataset",
    mutation: DeleteScalarDatasetDocument,
    preflight: (client, ids) => preflightDeletes(client, "ScalarDataset", ids),
  }),
};
