import { RoleGuard } from "@/core/connection/roles";
import { useDialog } from "@/core/dialogs/registry";
import NotFound from "@/core/layout/fallbacks/NotFound";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroEntity, MikroEntityKind } from "@/core/linkers";
import { PageAction } from "@/core/ui/page-action";
import { cn } from "@/core/util/utils";
import { ArrowLeft, Pencil, Puzzle } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FeatureCardinality, InstanceVerb, RuleMode, type KindFeatureFragment, useGetEntityKindQuery, useGetInstanceMentionsQuery } from "../api/graphql";
import { CURATOR_ROLES, featureLabel, GENERAL_FEATURE, whenText } from "../components/entity/features";
import { FeatureSymbol } from "../components/entity/FeatureSymbol";
import { KindTile } from "../components/entity/kindIcons";
import { kindFeatureLink } from "../components/entity/links";
import { MentionSource } from "../components/entity/MentionSource";
import { GlyphTile } from "../components/entity/reagentIcons";
import { FeatureShapeSymbols, featureShapes, shapesText } from "../components/entity/shapeIcons";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, IdChip, Panel, When } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { MIKRO_HELP } from "../help";

/** Rows asked for at once: what marks or measures one feature across a kind's entities. */
const MENTIONS = 200;

/** The feature in a large tile: its own symbol when it has one, else a plain part glyph. */
const FeatureTile = ({ kind, feature }: { kind: string; feature: KindFeatureFragment }) =>
  feature.symbol ? (
    <span className={cn("inline-flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted p-1")}>
      <FeatureSymbol kind={kind} feature={feature} className="size-full" />
    </span>
  ) : (
    <GlyphTile icon={Puzzle} size="lg" />
  );

/** A link to a sibling feature, by its symbol and name. */
const FeatureLink = ({ kind, feature }: { kind: string; feature: KindFeatureFragment }) => (
  <Link to={kindFeatureLink(kind, feature.key)} className="inline-flex items-center gap-1.5 hover:underline">
    {feature.symbol && (
      <span className="size-4 shrink-0">
        <FeatureSymbol kind={kind} feature={feature} className="size-full" />
      </span>
    )}
    {featureLabel(feature)}
  </Link>
);

/**
 * Where a feature is, and what is known of it: every shape and mask label
 * that MARKS it and every dataset that MEASURES it, across all of the kind's
 * entities, each linking to the data and to the one thing it is of.
 */
const FeatureMentions = ({ kindKey, feature }: { kindKey: string; feature: string }) => {
  const { data, loading, error } = useGetInstanceMentionsQuery({
    variables: { filters: { kindKey, feature }, pagination: { limit: MENTIONS } },
    fetchPolicy: "cache-and-network",
  });
  const rows = data?.instanceMentions;
  return (
    <Panel title="Data" count={rows?.length} flush>
      <RegistryTable
        loading={loading && !data}
        rows={rows}
        rowKey={(mention) => mention.id}
        empty={error ? "Couldn't load what marks it." : "Nothing marks or measures it yet: draw it in a scene, or link data to it."}
        columns={[
          { key: "data", header: "Data", cell: (mention) => <MentionSource source={mention} /> },
          {
            key: "entity",
            header: "Of",
            cell: (mention) =>
              mention.entity ? (
                <MikroEntity.DetailLink object={mention.entity} className="hover:underline">
                  {mention.entity.name}
                </MikroEntity.DetailLink>
              ) : null,
          },
          {
            key: "verb",
            header: "",
            className: "w-24",
            cell: (mention) => <Chip>{mention.verb === InstanceVerb.Marks ? "marks" : mention.verb.toLowerCase()}</Chip>,
          },
          { key: "when", header: "When", className: "w-28", cell: (mention) => <When at={mention.createdAt} /> },
        ]}
      />
      {rows && rows.length >= MENTIONS && <p className="px-3 py-2 text-xs text-muted-foreground">The newest {MENTIONS} shown.</p>}
    </Panel>
  );
};

/** `/mikro/entitykinds/:id/features/:feature`: one feature of a kind, and the data that marks or measures it. */
export const KindFeaturePage = asDetailQueryRoute(useGetEntityKindQuery, ({ data }) => {
  const kind = data.entityKind;
  const { feature: key = GENERAL_FEATURE } = useParams<{ feature: string }>();
  const { openDialog } = useDialog();
  const navigate = useNavigate();
  const feature = kind.features.find((candidate) => candidate.key === key);
  if (!feature) return <NotFound />;

  const label = featureLabel(feature);
  const parent = feature.parent ? kind.features.find((candidate) => candidate.key === feature.parent) : undefined;
  const parts = kind.features.filter((candidate) => candidate.parent === feature.key);
  const shapes = featureShapes(feature);

  return (
    <MikroEntityKind.ModelPage
      object={kind}
      title={`${label} · ${kind.label}`}
      help={MIKRO_HELP.kindFeature}
      crumbs={{ [kind.id]: kind.label }}
      pageActions={
        <>
          <PageAction alwaysShow size="sm" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate(MikroEntityKind.linkBuilder(kind.id))}>
            Back to {kind.label}
          </PageAction>
          <RoleGuard require={CURATOR_ROLES}>
            <PageAction alwaysShow size="sm" icon={<Pencil className="h-4 w-4" />} onClick={() => openDialog("editkindfeatures", { kind })}>
              Edit features
            </PageAction>
          </RoleGuard>
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={label}
            description={feature.description}
            rows={[
              ["Key", <span key="key" className="font-mono">{feature.key}</span>],
              [
                "Of",
                <MikroEntityKind.DetailLink key="kind" object={kind} className="inline-flex items-center gap-1.5 hover:underline">
                  <KindTile kind={kind} size="sm" />
                  {kind.label}
                </MikroEntityKind.DetailLink>,
              ],
              ["Part of", parent && <FeatureLink key="parent" kind={kind.id} feature={parent} />],
              ["How many", feature.cardinality === FeatureCardinality.One ? "One per entity" : "Many per entity"],
              ["Takes", shapesText(shapes)],
              ["Offered", whenText(feature.when) ?? "Everywhere"],
            ]}
          />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="KindFeatureDetail"
    >
      <PageBody>
        <ObjectHeader
          tile={<FeatureTile kind={kind.id} feature={feature} />}
          title={label}
          chips={
            <>
              <MikroEntityKind.DetailLink object={kind} className="inline-flex">
                <Chip className="hover:text-foreground">
                  <KindTile kind={kind} size="sm" className="-ml-1 h-3.5 w-3.5" />
                  {kind.label}
                </Chip>
              </MikroEntityKind.DetailLink>
              {!feature.general && <IdChip value={feature.key} />}
              {feature.cardinality === FeatureCardinality.One && <Chip>one per entity</Chip>}
              <FeatureShapeSymbols feature={feature} />
              {feature.when?.mode === RuleMode.Rule && <Chip>only under its conditions</Chip>}
            </>
          }
          meta={[feature.description, whenText(feature.when)].filter(Boolean).join(" · ") || undefined}
        />
        {parts.length > 0 && (
          <Panel title="Parts" count={parts.length}>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {parts.map((part) => (
                <li key={part.key}>
                  <FeatureLink kind={kind.id} feature={part} />
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <FeatureMentions kindKey={kind.key} feature={feature.key} />
      </PageBody>
    </MikroEntityKind.ModelPage>
  );
});

export default KindFeaturePage;
