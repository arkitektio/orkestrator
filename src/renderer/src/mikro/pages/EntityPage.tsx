import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroEntity, MikroEntityKind } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { CARD_FRAME_GRID } from "@/core/ui/card-frame";
import { Switch } from "@/core/ui/switch";
import { BrainCircuit, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BehaviourType, useGetEntityQuery, useGetInstanceMentionsQuery, useSuggestedAtlasesQuery } from "../api/graphql";
import { EntityStorage } from "../components/storage/EntityStorage";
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
import { Chip, IdChip, Panel, When, who } from "../components/knowledge/parts";
import { KindChip, MentionTable } from "../components/knowledge/tables";
import { EntityMeasured } from "../components/lineage/MeasuredSection";
import { MIKRO_HELP } from "../help";

/** Data about it; with its parts, data about anything it is made of. */
const Data = ({ entity }: { entity: string }) => {
  const [withParts, setWithParts] = useState(true);
  const { data, loading } = useGetInstanceMentionsQuery({
    variables: { filters: withParts ? { within: entity } : { entity }, pagination: { limit: 500 } },
  });
  return (
    <Panel
      title="Data"
      count={data?.instanceMentions.length}
      flush
      actions={
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch checked={withParts} onCheckedChange={setWithParts} /> with its parts
        </label>
      }
    >
      <MentionTable
        loading={loading}
        rows={data?.instanceMentions}
        showEntity={withParts}
        empty="No data mentions it yet. Mention it from a dataset’s Knowledge tab, or drag a dataset onto it."
      />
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
          <OpenInAtlas entity={entity.id} />
          <MikroEntity.ObjectButton alwaysShow object={entity} />
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={entity.name}
            description={entity.description}
            rows={[
              ["Kind", <MikroEntityKind.DetailLink key="kind" object={entity.kind} className="text-foreground hover:underline">{entity.kind.label}</MikroEntityKind.DetailLink>],
              ["Category", CATEGORY_LABEL[entity.kind.category]],
              ["Part of", entity.partOf && <MikroEntity.DetailLink key="partOf" object={entity.partOf} className="text-foreground hover:underline">{entity.partOf.name}</MikroEntity.DetailLink>],
              ["Reference", entity.reference && <span key="reference" className="font-mono">{entity.reference}</span>],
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
        <ObjectHeader
          tile={<KindTile kind={entity.kind} size="lg" />}
          title={entity.name}
          chips={
            <>
              <KindChip kind={entity.kind} />
              <Chip>{CATEGORY_LABEL[entity.kind.category]}</Chip>
              {entity.reference && <IdChip value={entity.reference} />}
            </>
          }
        >
          {entity.description && <p className="line-clamp-2 max-w-prose text-sm text-muted-foreground">{entity.description}</p>}
        </ObjectHeader>

        <EntityAttributes entity={entity} history={entity.attributeHistory} />
        <EntityStorage entity={entity.id} storable={storable} />
        <RelationsPanel entity={entity.id} />

        <Panel
          title="Timeline"
          count={entity.history.length + entity.measurements.length}
          flush
          actions={
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Switch checked={inherited} onCheckedChange={setInherited} /> with what it is part of
            </label>
          }
        >
          <div className="grid gap-3 p-3">
            <RecordEventButton entity={entity.id} />
            <EntityTimeline
              entityId={entity.id}
              history={entity.history}
              measurements={entity.measurements}
              ancestors={ancestorIds}
              parts={partIds}
              inherited={inherited}
            />
          </div>
        </Panel>

        <Data entity={entity.id} />

        <Panel
          title="Parts"
          count={entity.parts.length}
          actions={
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={newPart}>
              <Plus className="mr-1 h-3 w-3" /> New Part
            </Button>
          }
        >
          {entity.parts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing is part of it.</p>
          ) : (
            <div className={CARD_FRAME_GRID}>
              {entity.parts.map((part) => (
                <EntityCard key={part.id} item={part} />
              ))}
            </div>
          )}
        </Panel>

        {entity.scalars.length > 0 && (
          <Panel title="Scalars" count={entity.scalars.length}>
            <ScalarTable scalars={entity.scalars} />
          </Panel>
        )}

        <EntityMeasured id={entity.id} />
      </PageBody>
    </MikroEntity.ModelPage>
  );
});

export default EntityPage;
