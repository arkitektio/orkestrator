import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroEntity, MikroEntityKind, MikroScene } from "@/core/linkers";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { Switch } from "@/core/ui/switch";
import { CARD_FRAME_GRID } from "@/core/ui/card-frame";
import { cn } from "@/core/util/utils";
import { ArrowDownUp, Box, BrainCircuit, Check, Eye, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BehaviourType,
  type DetailEntityFragment,
  EntityGraphRootKind,
  KindCategory,
  useGetEntityQuery,
  useAutoVisualizeMutation,
  useGetEntityStorageQuery,
  useGetInstanceMentionsQuery,
  useStructureMarksQuery,
  useSuggestedAtlasesQuery,
} from "../api/graphql";
import { EntityPlaceLine } from "../components/storage/EntityStorage";
import { EntityGraphButton } from "../components/entitygraph/EntityGraphButton";
import { entityAtlasLink } from "../components/atlas/links";
import { EntityCard } from "../components/cards/KnowledgeCards";
import { CATEGORY_LABEL } from "../components/entity/categories";
import { EntityAttributes } from "../components/entity/EntityAttributes";
import { EntityDna } from "../components/entity/dna/DnaPanels";
import { EntityProjects } from "../components/entity/EntityKnowledge";
import { RelationsPanel } from "../components/entity/RelationsPanel";
import { ancestorsOf } from "../components/entity/entityFacts";
import { EntityTimeline, seenInOneMeasurement } from "../components/entity/EntityTimeline";
import { RecordEventButton } from "../components/entity/RecordEventButton";
import { ScalarTable } from "../components/entity/ScalarTable";
import { KindTile } from "../components/entity/kindIcons";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { IdChip, Panel, When, who } from "../components/knowledge/parts";
import { MentionSource } from "../components/entity/MentionSource";
import { featureTag } from "../components/entity/features";
import { EntityMeasured } from "../components/lineage/MeasuredSection";
import { MIKRO_HELP } from "../help";
import { visualizationLink } from "../lib/visualize";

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

/**
 * Data about it, in the Info rail: one line per piece of data (what it is, how it speaks
 * of it), with its parts, data about anything it is made of. The timeline shows the data
 * itself, at its measurement; this is the index. Nothing about it at all, nothing shown.
 */
const DataRail = ({ entity, hasParts }: { entity: string; hasParts: boolean }) => {
  const [withParts, setWithParts] = useState(true);
  const { data } = useGetInstanceMentionsQuery({
    variables: { filters: withParts ? { within: entity } : { entity }, pagination: { limit: 500 } },
  });
  const rows = data?.instanceMentions;
  // With its parts is everything: none there, none anywhere.
  if (withParts && (!rows || rows.length === 0)) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold">
          Data {rows && <span className="font-normal text-muted-foreground">{rows.length}</span>}
        </div>
        {hasParts && (
          <Including on={withParts} onChange={setWithParts}>
            with its parts
          </Including>
        )}
      </div>
      {rows && rows.length === 0 && <div className="text-xs text-muted-foreground">Nothing mentions it itself, only its parts.</div>}
      <ul className="flex flex-col gap-1.5">
        {rows?.map((row) => (
          <li key={row.id} className="min-w-0 text-xs">
            <div className="truncate text-foreground">
              <MentionSource source={row} />
            </div>
            <div className="truncate text-[0.7rem] text-muted-foreground">
              {row.verb.toLowerCase()}
              {row.entity.id !== entity && (
                <>
                  {" "}
                  <MikroEntity.DetailLink object={row.entity} className="text-foreground/80 hover:underline">
                    {row.entity.name}
                  </MikroEntity.DetailLink>
                </>
              )}
              {featureTag(row.feature) && <> › {featureTag(row.feature)}</>}
              {row.acquiredAt && (
                <>
                  {" · "}
                  <When at={row.acquiredAt} />
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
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

/**
 * Its frame (a specimen's main space) in a scene: "Open in scene" when the frame has one
 * (the newest), else "Visualize in scene", which stages one over the frame the way a
 * coordinate system's own page does (`autoVisualize`) and opens it. Nothing without a frame.
 */
const FrameSceneButton = ({ frame }: { frame: DetailEntityFragment["frame"] }) => {
  const navigate = useNavigate();
  const [visualize, { loading }] = useAutoVisualizeMutation({
    // The frame has a scene now: the button turns into "Open in scene".
    refetchQueries: ["GetEntity"],
  });
  if (!frame) return null;
  const scene = frame.scenes[0];
  if (scene)
    return (
      <Button variant="outline" size="sm" asChild>
        <MikroScene.DetailLink object={scene} title={`Open ${scene.name}, in ${frame.name}`}>
          <Box className="mr-1 h-3 w-3" /> Open in scene
        </MikroScene.DetailLink>
      </Button>
    );
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={loading}
      title={`Make a scene over ${frame.name}`}
      onClick={() =>
        void visualize({ variables: { input: { coordinateSystem: frame.id } } })
          .then(({ data }) => data && navigate(visualizationLink(data.autoVisualize)))
          .catch(reportErrorAs("Couldn't visualize it in a scene"))
      }
    >
      <Eye className="mr-1 h-3 w-3" /> {loading ? "Visualizing…" : "Visualize in scene"}
    </Button>
  );
};

export const EntityPage = asDetailQueryRoute(useGetEntityQuery, ({ data }) => {
  const entity = data.entity;
  const { openDialog } = useDialog();
  const [inherited, setInherited] = useState(true);
  const [order, setOrder] = useState<"newest" | "oldest">("oldest");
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
  // A structure (a cell, an AIS) undergoes no protocol: it is seen, in the shapes marking it
  // and the measurements under them. Its page tells that, not a story of events.
  const structure = entity.kind.category === KindCategory.Structure;
  const { data: marks } = useStructureMarksQuery({ variables: { entity: entity.id }, skip: !structure });
  // Seen in one measurement only: a card, nothing to order in time.
  const seenOnce = structure && seenInOneMeasurement(marks?.instanceMentions ?? [], entity.measurements);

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
          <EntityGraphButton kind={EntityGraphRootKind.Entity} id={entity.id} view="lineage" />
          <EntityGraphButton kind={EntityGraphRootKind.Entity} id={entity.id} view="relations" />
          <FrameSceneButton frame={entity.frame} />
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
          >
            <DataRail entity={entity.id} hasParts={entity.parts.length > 0} />
          </InfoRail>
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

        <EntityDna entity={entity} />

        {/* The middle of the page: what happened to it, read as a story (oldest first) unless flipped, and where to add the next.
            A structure's is where it was seen: each shape marking it, and the measurement under it. */}
        <Panel
          plain
          title={structure ? "Seen in" : "Timeline"}
          actions={
            <>
              {entity.partOf && (
                // On: its whole line (what it came from, up to where it was made from it).
                // Off: only what happened to it itself.
                <label
                  className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted"
                  title={
                    inherited
                      ? `Showing what it came from (${ancestors.map((ancestor) => ancestor.name).join(" › ")}); switch off to see only itself`
                      : `Only itself; switch on to see what it came from (${ancestors.map((ancestor) => ancestor.name).join(" › ")})`
                  }
                >
                  <Switch checked={inherited} onCheckedChange={setInherited} className="scale-75" />
                  <span className={inherited ? "text-foreground" : undefined}>Lineage</span>
                </label>
              )}
              {!seenOnce && (
                <button
                  type="button"
                  onClick={() => setOrder(order === "newest" ? "oldest" : "newest")}
                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  title={order === "newest" ? "Read it as a story, oldest first" : "Newest first"}
                >
                  <ArrowDownUp className="h-3 w-3" />
                  {order === "newest" ? "Newest first" : "Oldest first"}
                </button>
              )}
              {!structure && <RecordEventButton entity={entity.id} quiet />}
            </>
          }
        >
          <EntityTimeline
            entityId={entity.id}
            history={structure ? [] : entity.history}
            measurements={entity.measurements}
            marks={marks?.instanceMentions ?? []}
            changes={entity.attributeHistory}
            placements={storage?.entity.placements ?? []}
            ancestors={ancestorIds}
            parts={partIds}
            inherited={inherited}
            order={order}
            empty={
              structure
                ? "Not marked on any image yet. Say which structure a shape shows from the shape's Knowledge sidebar."
                : undefined
            }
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
