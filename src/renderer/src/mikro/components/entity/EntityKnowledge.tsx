import { MikroEntity, MikroProject } from "@/core/linkers";
import { ErrorNote } from "@/core/ui/error-note";
import { type ReactNode, useMemo } from "react";
import { useGetEntityQuery, useGetProjectsQuery } from "../../api/graphql";
import { Panel } from "../knowledge/parts";
import { EntityStoredAt } from "../storage/EntityStorage";
import { EntityAttributes } from "./EntityAttributes";
import { ancestorsOf } from "./entityFacts";
import { EntityTimeline } from "./EntityTimeline";
import { KindTile } from "./kindIcons";
import { RecordEventButton } from "./RecordEventButton";

const NO_PARTS: ReadonlySet<string> = new Set();

/** The projects holding it, also through what it is part of; `empty` while there are none. */
export const EntityProjects = ({ entity, empty = "In no project" }: { entity: string; empty?: string | null }) => {
  const { data } = useGetProjectsQuery({ variables: { filters: { entity }, pagination: { limit: 50 } } });
  const projects = data?.projects ?? [];
  if (projects.length === 0) return empty ? <span>{empty}</span> : null;
  return (
    <ul className="flex flex-col gap-0.5">
      {projects.map((project) => (
        <li key={project.id}>
          <MikroProject.DetailLink object={project} className="text-foreground hover:underline">
            {project.name}
          </MikroProject.DetailLink>
        </li>
      ))}
    </ul>
  );
};

/** The projects it appears in, as a sidebar panel; nothing while it is in none. */
const ProjectsPanel = ({ entity }: { entity: string }) => {
  const { data } = useGetProjectsQuery({ variables: { filters: { entity }, pagination: { limit: 50 } } });
  if (!data?.projects.length) return null;
  return (
    <Panel title="Projects" count={data.projects.length}>
      <EntityProjects entity={entity} empty={null} />
    </Panel>
  );
};

/**
 * One thing the data is about, for a sidebar: where it is kept now (when it is stored), what
 * happened to it from first to last (with what reached it through what it is part of), the
 * projects it is in, and its attributes,
 * changed in place or in their dialog, with the values they held before. `action` sits at
 * the header's right (what can be undone about the link), `note` under the name (the
 * feature, the image it is known through); `header={false}` leaves the name out, for a
 * place that already shows it (an unfolded row).
 */
export const AboutEntity = ({
  id,
  action,
  note,
  header = true,
}: {
  id: string;
  action?: ReactNode;
  note?: ReactNode;
  header?: boolean;
}) => {
  const { data, error } = useGetEntityQuery({ variables: { id } });
  const entity = data?.entity;
  const ancestors = useMemo(() => new Set(entity ? ancestorsOf(entity).map((ancestor) => ancestor.id) : []), [entity]);
  if (error) return <ErrorNote error={error} title="Couldn't load what the data is about" />;
  if (!entity) return null;
  return (
    <div className="grid gap-4">
      {header && (
        <div className="flex min-w-0 items-start gap-2">
          <KindTile kind={entity.kind} size="sm" />
          <div className="min-w-0 flex-1">
            <MikroEntity.DetailLink object={entity} className="block truncate text-sm font-medium hover:underline">
              {entity.name}
            </MikroEntity.DetailLink>
            <div className="truncate text-xs text-muted-foreground">{entity.kind.label}</div>
            {note && <div className="truncate text-xs text-muted-foreground">{note}</div>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <EntityStoredAt entity={entity.id} />
      <Panel title="Timeline">
        <div className="grid gap-2">
          <EntityTimeline
            entityId={entity.id}
            history={entity.history}
            measurements={entity.measurements}
            ancestors={ancestors}
            parts={NO_PARTS}
            inherited
            order="oldest"
            compact
            empty="Nothing was recorded for it yet."
          />
          <RecordEventButton entity={entity.id} />
        </div>
      </Panel>
      <ProjectsPanel entity={entity.id} />
      <EntityAttributes entity={entity} history={entity.attributeHistory} columns={1} />
    </div>
  );
};
