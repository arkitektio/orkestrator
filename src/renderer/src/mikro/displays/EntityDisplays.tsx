import { DisplayWidgetProps } from "@/core/smart/display/registry";
import { MikroEntity, MikroEntityKind, MikroProject, MikroMeasurementEvent, MikroProtocol, MikroProtocolEvent, MikroScalarDataset } from "@/core/linkers";
import type { ReactNode } from "react";
import {
  useGetEntitiesQuery,
  useGetEntityKindsQuery,
  useGetProjectsQuery,
  useGetProtocolEventQuery,
  useGetMeasurementEventQuery,
  useGetProtocolsQuery,
  useGetScalarDatasetQuery,
} from "@/mikro/api/graphql";
import { measurementName } from "../components/entity/Measurements";
import { dayLabel } from "@/mikro/components/entity/entityFacts";
import { scalarValue } from "@/mikro/components/entity/scalarFacts";

const Line = ({ title, detail }: { title: ReactNode; detail?: ReactNode }) => (
  <div className="flex min-w-0 items-center gap-2">
    <span className="truncate text-sm font-medium">{title}</span>
    {detail && <span className="shrink-0 text-xs text-muted-foreground">{detail}</span>}
  </div>
);

const Missing = ({ what }: { what: string }) => <div className="text-xs text-muted-foreground">{what} not found</div>;

export const EntityDisplay = ({ id }: DisplayWidgetProps) => {
  const { data } = useGetEntitiesQuery({ variables: { filters: { ids: [id] } } });
  const entity = data?.entities[0];
  if (!entity) return <Missing what="Entity" />;
  return (
    <MikroEntity.DetailLink object={entity}>
      <Line title={entity.name} detail={entity.partOf ? `${entity.kind.label} · in ${entity.partOf.name}` : entity.kind.label} />
    </MikroEntity.DetailLink>
  );
};

export const EntityKindDisplay = ({ id }: DisplayWidgetProps) => {
  const { data } = useGetEntityKindsQuery({ variables: { filters: { ids: [id] } } });
  const kind = data?.entityKinds[0];
  if (!kind) return <Missing what="Kind" />;
  return (
    <MikroEntityKind.DetailLink object={kind}>
      <Line title={kind.label} detail={<span className="font-mono">{kind.key}</span>} />
    </MikroEntityKind.DetailLink>
  );
};

export const ProtocolDisplay = ({ id }: DisplayWidgetProps) => {
  const { data } = useGetProtocolsQuery({ variables: { filters: { ids: [id] } } });
  const protocol = data?.protocols[0];
  if (!protocol) return <Missing what="Protocol" />;
  return (
    <MikroProtocol.DetailLink object={protocol}>
      <Line title={protocol.name} detail={protocol.roles.filter((role) => !role.implicit).map((role) => role.key).join(", ")} />
    </MikroProtocol.DetailLink>
  );
};

export const ProtocolEventDisplay = ({ id }: DisplayWidgetProps) => {
  const { data } = useGetProtocolEventQuery({ variables: { id } });
  const event = data?.protocolEvent;
  if (!event) return <Missing what="Event" />;
  return (
    <MikroProtocolEvent.DetailLink object={event}>
      <Line title={event.protocol.name} detail={`${dayLabel(event.start)} · ${event.participants.map((p) => p.entity.name).join(", ")}`} />
    </MikroProtocolEvent.DetailLink>
  );
};

export const MeasurementEventDisplay = ({ id }: DisplayWidgetProps) => {
  const { data } = useGetMeasurementEventQuery({ variables: { id } });
  const measurement = data?.measurementEvent;
  if (!measurement) return <Missing what="Measurement" />;
  return (
    <MikroMeasurementEvent.DetailLink object={measurement}>
      <Line title={measurementName(measurement)} detail={`${dayLabel(measurement.start)} · ${measurement.measured.map((m) => m.entity.name).join(", ")}`} />
    </MikroMeasurementEvent.DetailLink>
  );
};

export const ScalarDatasetDisplay = ({ id }: DisplayWidgetProps) => {
  const { data } = useGetScalarDatasetQuery({ variables: { id } });
  const scalar = data?.scalarDataset;
  if (!scalar) return <Missing what="Scalar" />;
  return (
    <MikroScalarDataset.DetailLink object={scalar}>
      <Line title={<span className="font-mono tabular-nums">{scalarValue(scalar)}</span>} detail={scalar.name} />
    </MikroScalarDataset.DetailLink>
  );
};

export const ProjectDisplay = ({ id }: DisplayWidgetProps) => {
  const { data } = useGetProjectsQuery({ variables: { filters: { ids: [id] } } });
  const project = data?.projects[0];
  if (!project) return <Missing what="Project" />;
  return (
    <MikroProject.DetailLink object={project}>
      <Line title={project.name} detail={`${project.entityCount} ${project.entityCount === 1 ? "entity" : "entities"}`} />
    </MikroProject.DetailLink>
  );
};
