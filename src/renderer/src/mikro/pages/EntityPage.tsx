import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroEntity, MikroEntityKind } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { CARD_FRAME_GRID } from "@/core/ui/card-frame";
import { cn } from "@/core/util/utils";
import { BrainCircuit, Check, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BehaviourType, EntityGraphRootKind, useGetEntityQuery, useGetEntityStorageQuery, useGetInstanceMentionsQuery, useSuggestedAtlasesQuery } from "../api/graphql";
import { EntityPlaceLine } from "../components/storage/EntityStorage";
import { EntityGraphButton } from "../components/entitygraph/EntityGraphButton";
import { entityAtlasLink } from "../components/atlas/links";
import { EntityCard } from "../components/cards/KnowledgeCards";
import { CATEGORY_LABEL } from "../components/entity/categories";
import { EntityAttributes } from "../components/entity/EntityAttributes";
import { EntityProjects } from "../components/entity/EntityKnowledge";
import { RelationsPanel } from "../components/entity/RelationsPanel";
import { ancestorsOf } from "../components/entity/entityFacts";
import { EntityTimeline } from "../components/entity/EntityTimeline";
import { RecordEventButton } from "../components/entity/RecordEventButton";
import { ScalarTable } from "../components/entity/ScalarTable";
import { KindTile } from "../components/entity/kindIcons";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { IdChip, Panel, When, who } from "../components/knowledge/parts";
import { MentionTable } from "../components/knowledge/tables";
import { EntityMeasured } from "../components/lineage/MeasuredSection";
import { MIKRO_HELP } from "../help";

/** A quiet on/off in a section's heading: says what it adds, ticked while it does. */
const Including = ({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: React.ReactNode }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={() => onChange(!on)}
    className={cn(
      "inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs transition-colors hover:bg-muted",
      on ? "text-foreground" : "text-muted-foreground",
    )}
  >
    <Check className={cn("h-3 w-3", !on && "opacity-0")} />
    {children}
  </button>
);

/** Data about it; with its parts, data about anything it is made of. Nothing about it at all, nothing shown. */
const Data = ({ entity, hasParts }: { entity: string; hasParts: boolean }) => {
  const [withParts, setWithParts] = useState(true);
  const { data, loading } = useGetInstanceMentionsQuery({
    variables: { filters: withParts ? { within: entity } : { entity }, pagination: { limit: 500 } },
  });
  const rows = data?.instanceMentions;
  // With its parts is everything: none there, none anywhere.
  if (withParts && (!rows || rows.length === 0)) return null;
  return (
    <Panel
      plain
      title="Data"
      count={rows?.length}
      actions={
        hasParts && (
          <Including on={withParts} onChange={setWithParts}>
            with its parts
          </Including>
        )
      }
    >
      <div className="overflow-hidden rounded-lg border border-border/50">
        <MentionTable loading={loading} rows={rows} showEntity={withParts} empty="Nothing mentions it itself, only its parts." />
      </div>
    </Panel>
  );
};

/** Shown only when an atlas maps its species (or that of what it is part of). */
const OpenInAtlas = ({ entity }: { entity: string }) => {
  const { data } = useSuggestedAtlasesQuery({ variables: { entity } });
  const atlas = data?.suggestedAtlases[0];
  if (!atlas) return null;
  return (
    <Button variant="outline" size="sm" asChild>
      <Link to={entityAtlasLink(entity)} title={`In ${atlas.name}`}>
        <BrainCircuit className="mr-1 h-3 w-3" /> Open in atlas
      </Link>
    </Button>
  );
};

export const EntityPage = asDetailQueryRoute(useGetEntityQuery, ({ data }) => {
  const entity = data.entity;
  const { openDialog } = useDialog();
  const [inherited, setInherited] = useState(true);
  const ancestors = ancestorsOf(entity);
  const ancestorIds = useMemo(() => new Set(ancestorsOf(entity).map((ancestor) => ancestor.id)), [entity]);
  // Its parts, as far down as data reaches: whom a measurement of a part is "of".
  const { data: within } = useGetInstanceMentionsQuery({ variables: { filters: { within: entity.id }, pagination: { limit: 1000 } } });
  const partIds = useMemo(
    () => new Set((within?.instanceMentions ?? []).map((mention) => mention.entity.id).filter((id) => id !== entity.id)),
    [within, entity.id],
  );
  const newPart = () => openDialog("createmikroentity", { partOf: entity.id }, { size: "medium" });
  // Its kind says it is kept somewhere (and how): the "Stored" section shows even before it is put away.
  const storing = entity.kind.behaviours.find((behaviour) => behaviour.type === BehaviourType.Storable);
  const storable = storing ? (storing.storageConditions ?? null) : false;
  // Where it was kept: each move is on the timeline.
  const { data: storage } = useGetEntityStorageQuery({ variables: { id: entity.id } });

  return (
    <MikroEntity.ModelPage
      object={entity}
      title={entity.name}
      help={MIKRO_HELP.entity}
      crumbs={{ [entity.id]: entity.name }}
      trail={ancestors.map((ancestor) => ({ to: MikroEntity.linkBuilder(ancestor.id), label: ancestor.name }))}
      actions={<MikroEntity.Actions object={entity} />}
      pageActions={
        <>
          <Button variant="outline" size="sm" onClick={newPart}>
            <Plus className="mr-1 h-3 w-3" /> New Part
          </Button>
          <EntityGraphButton kind={EntityGraphRootKind.Entity} id={entity.id} />
          <OpenInAtlas entity={entity.id} />
          <MikroEntity.ObjectButton alwaysShow object={entity} />
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={entity.name}
            rows={[
              ["Kind", <MikroEntityKind.DetailLink key="kind" object={entity.kind} className="text-foreground hover:underline">{entity.kind.label}</MikroEntityKind.DetailLink>],
              ["Category", CATEGORY_LABEL[entity.kind.category]],
              ["Part of", entity.partOf && <MikroEntity.DetailLink key="partOf" object={entity.partOf} className="text-foreground hover:underline">{entity.partOf.name}</MikroEntity.DetailLink>],
              ["Reference", entity.reference && <IdChip key="reference" value={entity.reference} />],
              ["Frame", entity.frame?.name],
              ["Projects", <EntityProjects key="projects" entity={entity.id} />],
              ["Recorded", <span key="recorded"><When at={entity.createdAt} />{entity.creator && <> by {who(entity.creator)}</>}</span>],
            ]}
          />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="EntityDetail"
    >
      <PageBody>
        {/* Who it is, in one line: what kind, what it is part of, where it is kept. */}
        <ObjectHeader
          tile={<KindTile kind={entity.kind} size="lg" />}
          title={entity.name}
          meta={
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <MikroEntityKind.DetailLink object={entity.kind} className="text-foreground hover:underline">
                {entity.kind.label}
              </MikroEntityKind.DetailLink>
              <span>· {CATEGORY_LABEL[entity.kind.category]}</span>
              {entity.partOf && (
                <span>
                  · part of{" "}
                  <MikroEntity.DetailLink object={entity.partOf} className="text-foreground hover:underline">
                    {entity.partOf.name}
                  </MikroEntity.DetailLink>
                </span>
              )}
              <EntityPlaceLine entity={entity.id} storable={storable} prefix="·" />
            </span>
          }
        />

        <EntityAttributes entity={entity} history={entity.attributeHistory} onlySet />

        {/* The middle of the page: what happened to it, newest first, and where to add the next. */}
        <Panel
          plain
          title="Timeline"
          actions={
            <>
              {entity.partOf && (
                <Including on={inherited} onChange={setInherited}>
                  with {entity.partOf.name}
                </Including>
              )}
              <RecordEventButton entity={entity.id} quiet />
            </>
          }
        >
          <EntityTimeline
            entityId={entity.id}
            history={entity.history}
            measurements={entity.measurements}
            changes={entity.attributeHistory}
            placements={storage?.entity.placements ?? []}
            ancestors={ancestorIds}
            parts={partIds}
            inherited={inherited}
          />
        </Panel>

        <RelationsPanel entity={entity.id} />

        {entity.parts.length > 0 && (
          <Panel plain title="Parts" count={entity.parts.length}>
            <div className={CARD_FRAME_GRID}>
              {entity.parts.map((part) => (
                <EntityCard key={part.id} item={part} />
              ))}
            </div>
          </Panel>
        )}

        <Data entity={entity.id} hasParts={entity.parts.length > 0} />

        {entity.scalars.length > 0 && (
          <Panel plain title="Scalars" count={entity.scalars.length}>
            <ScalarTable scalars={entity.scalars} />
          </Panel>
        )}

        <EntityMeasured id={entity.id} />
      </PageBody>
    </MikroEntity.ModelPage>
  );
});

export default EntityPage;
