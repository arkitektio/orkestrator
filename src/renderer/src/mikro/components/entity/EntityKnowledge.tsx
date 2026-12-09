import { MikroEntity, MikroProject } from "@/core/linkers";
import { ErrorNote } from "@/core/ui/error-note";
import { useMemo } from "react";
import { useGetEntityQuery, useGetInstanceMentionsQuery, useGetProjectsQuery } from "../../api/graphql";
import { Panel } from "../knowledge/parts";
import { EntityStoredAt } from "../storage/EntityStorage";
import { EntityAttributes } from "./EntityAttributes";
import { ancestorsOf } from "./entityFacts";
import { EntityTimeline } from "./EntityTimeline";
import { KindTile } from "./kindIcons";
import { instanceFilterOf, type MentionTarget } from "./mentionTargets";
import { RecordEventButton } from "./RecordEventButton";

/** Past this many, a data page links the things it is about instead of unfolding each. */
const UNFOLDED = 3;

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
 * changed in place or in their dialog, with the values they held before.
 */
const AboutEntity = ({ id }: { id: string }) => {
  const { data, error } = useGetEntityQuery({ variables: { id } });
  const entity = data?.entity;
  const ancestors = useMemo(() => new Set(entity ? ancestorsOf(entity).map((ancestor) => ancestor.id) : []), [entity]);
  if (error) return <ErrorNote error={error} title="Couldn't load what the data is about" />;
  if (!entity) return null;
  return (
    <div className="grid gap-4">
      <div className="flex min-w-0 items-center gap-2">
        <KindTile kind={entity.kind} size="sm" />
        <div className="min-w-0">
          <MikroEntity.DetailLink object={entity} className="block truncate text-sm font-medium hover:underline">
            {entity.name}
          </MikroEntity.DetailLink>
          <div className="truncate text-xs text-muted-foreground">{entity.kind.label}</div>
        </div>
      </div>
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

/** For each thing the data is about (a few at most), where it is kept, its story, projects and attributes. */
export const AboutEntities = ({ target }: { target: MentionTarget }) => {
  const { data } = useGetInstanceMentionsQuery({ variables: { filters: instanceFilterOf(target), pagination: { limit: 100 } } });
  const ids = useMemo(() => [...new Set((data?.instanceMentions ?? []).map((mention) => mention.entity.id))], [data]);
  if (ids.length === 0) return null;
  return (
    <div className="grid gap-6 border-t border-border/50 p-3">
      {ids.slice(0, UNFOLDED).map((id) => (
        <AboutEntity key={id} id={id} />
      ))}
      {ids.length > UNFOLDED && (
        <p className="text-xs text-muted-foreground">
          And {ids.length - UNFOLDED} more: open them from the list above.
        </p>
      )}
    </div>
  );
};
