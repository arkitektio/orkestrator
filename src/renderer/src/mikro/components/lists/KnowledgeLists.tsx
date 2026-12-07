import { createList } from "@/core/layout/createList";
import { MikroEntity, MikroEntityKind, MikroMeasurementEvent, MikroProject, MikroProtocol, MikroScalarDataset } from "@/core/linkers";
import { CARD_FRAME_MIN_WIDTH } from "@/core/ui/card-frame";
import {
  useGetEntitiesQuery,
  useGetEntityKindsQuery,
  useGetMeasurementEventsQuery,
  useGetProjectsQuery,
  useGetProtocolsQuery,
  useGetScalarDatasetsQuery,
} from "../../api/graphql";
import {
  EntityCard,
  EntityKindCard,
  MeasurementEventCard,
  ProjectCard,
  ProtocolCard,
  ScalarDatasetCard,
} from "../cards/KnowledgeCards";

// `autoHide: false`: a filtered page that comes back empty says so rather than vanishing.
const GRID = { autoHide: false, defaultLimit: 40, minItemWidth: CARD_FRAME_MIN_WIDTH + 30 } as const;

export const EntityList = createList({
  ...GRID,
  useHook: useGetEntitiesQuery,
  dataKey: "entities",
  ItemComponent: EntityCard,
  smart: MikroEntity,
  emptyTitle: "No entities found",
  emptyDescription: "Nothing matches these filters.",
});

export const EntityKindList = createList({
  ...GRID,
  useHook: useGetEntityKindsQuery,
  dataKey: "entityKinds",
  ItemComponent: EntityKindCard,
  smart: MikroEntityKind,
  emptyTitle: "No kinds found",
  emptyDescription: "Nothing matches these filters.",
});

export const ProtocolList = createList({
  ...GRID,
  useHook: useGetProtocolsQuery,
  dataKey: "protocols",
  ItemComponent: ProtocolCard,
  smart: MikroProtocol,
  emptyTitle: "No protocols found",
  emptyDescription: "Nothing matches these filters.",
});

export const MeasurementEventList = createList({
  ...GRID,
  useHook: useGetMeasurementEventsQuery,
  dataKey: "measurementEvents",
  ItemComponent: MeasurementEventCard,
  smart: MikroMeasurementEvent,
  emptyTitle: "No measurements found",
  emptyDescription: "Record one by selecting datasets and choosing Record Measurement….",
});

export const ProjectList = createList({
  ...GRID,
  useHook: useGetProjectsQuery,
  dataKey: "projects",
  ItemComponent: ProjectCard,
  smart: MikroProject,
  emptyTitle: "No projects found",
  emptyDescription: "Nothing matches these filters.",
});

export const ScalarDatasetList = createList({
  ...GRID,
  useHook: useGetScalarDatasetsQuery,
  dataKey: "scalarDatasets",
  ItemComponent: ScalarDatasetCard,
  smart: MikroScalarDataset,
  emptyTitle: "No scalars found",
  emptyDescription: "Nothing matches these filters.",
});
