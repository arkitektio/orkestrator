import { useDialog } from "@/core/dialogs/registry";
import { conditionsText } from "../components/storage/storageFacts";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroEntityKind } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { Columns3, Database, Pencil } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { kindDataLink, kindSchemaLink, reagentLink } from "../components/entity/links";
import { BehaviourType, type DetailEntityKindFragment, KindCategory, useGetClassMentionsQuery, useGetEntityKindQuery } from "../api/graphql";
import { CATEGORY_HINT, CATEGORY_LABEL } from "../components/entity/categories";
import { KindTags } from "../components/entity/KindTags";
import { MentionSource } from "../components/entity/MentionSource";
import { KindStructureInfo, ListedIn, ReagentOverview } from "../components/entity/ReagentOverview";
import { GlyphTile, REAGENT_ICON } from "../components/entity/reagentIcons";
import { REAGENT_LABEL, reagentTypeOf } from "../components/entity/reagentTypes";
import { KindDna } from "../components/entity/dna/DnaPanels";
import { KindEntityTable } from "../components/entity/KindEntityTable";
import { KindFeaturesPanel } from "../components/entity/KindFeaturesPanel";
import { KindContainsList } from "../components/entity/KindContainsPanel";
import { PinKindButton } from "../components/entity/PinKindButton";
import { featureTag } from "../components/entity/features";
import { KindTile } from "../components/entity/kindIcons";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, IdChip, Panel, When } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { MIKRO_HELP } from "../help";
import { fluorescencesOf, offerText, stainingsOf, symbologyText } from "../components/entity/behaviours";
import { openInBrowser } from "@/core/util/openInBrowser";
import { Expiry } from "../components/entity/Expiry";
import { columnLabel, keyLabel, stainText } from "../components/entity/parameterKeys";
import { formatUnit } from "@/core/util/units";

/** Channels that show the kind and shapes classified as one. */
export const ShownIn = ({ kind }: { kind: string }) => {
  const { data, loading } = useGetClassMentionsQuery({ variables: { filters: { kind }, pagination: { limit: 200 } } });
  return (
    <Panel title="Shown in" count={data?.classMentions.length} flush>
      <RegistryTable
        loading={loading} rows={data?.classMentions}
        rowKey={(mention) => mention.id}
        empty="No channel shows it and no shape is classified as one yet."
        columns={[
          { key: "data", header: "Data", cell: (mention) => <MentionSource source={mention} /> },
          {
            key: "verb",
            header: "",
            className: "w-32",
            cell: (mention) => (
              <Chip>
                {mention.verb.toLowerCase()}
                {featureTag(mention.feature) && ` · ${featureTag(mention.feature)}`}
              </Chip>
            ),
          },
        ]}
      />
    </Panel>
  );
};

const KindLink = ({ kind }: { kind: { id: string; label: string } }) => (
  <MikroEntityKind.DetailLink object={kind} className="hover:underline">
    {kind.label}
  </MikroEntityKind.DetailLink>
);

const EACH_WORD: Record<BehaviourType, string> = {
  [BehaviourType.Fluoresces]: "Fluoresces",
  [BehaviourType.Stains]: "Stains",
  [BehaviourType.Binds]: "Binds",
  [BehaviourType.Bears]: "Carries",
  [BehaviourType.Expires]: "Expires",
  [BehaviourType.Relates]: "Relates",
  [BehaviourType.Storable]: "Stored",
  [BehaviourType.Orderable]: "Ordered",
  [BehaviourType.Quantified]: "Counted",
  [BehaviourType.Identifiable]: "Identifiable",
  [BehaviourType.Barcoded]: "Barcoded",
  [BehaviourType.Encodes]: "Encodes",
};

/** The `reagentRows` the "What it does" drawing (`ReagentOverview`) already shows. */
export const DRAWN_ROWS: ReadonlySet<string> = new Set(["Binds", "Carries", "Fluoresces", "Encodes"]);

/** What it does as a reagent or dye: the facts channels derive what they show from. */
export const reagentRows = (kind: DetailEntityKindFragment): [string, React.ReactNode][] => {
  const rows: [string, React.ReactNode][] = [];
  const links = (kinds: { id: string; label: string }[]) => (
    <span className="flex flex-wrap gap-x-2">
      {kinds.map((k) => (
        <KindLink key={k.id} kind={k} />
      ))}
    </span>
  );
  if (kind.binds.length) rows.push(["Binds", links(kind.binds)]);
  if (kind.bears.length) rows.push(["Carries", links(kind.bears)]);
  for (const b of kind.behaviours)
    if (b.type === BehaviourType.Encodes && b.target)
      rows.push(["Encodes", links([b.target])]);
  for (const fluorescence of fluorescencesOf(kind))
    rows.push(["Fluoresces", `${fluorescence.excitation ?? "?"} → ${fluorescence.emission} (excitation → emission)`]);
  for (const staining of stainingsOf(kind))
    rows.push(["Stains", [staining.absorbance && `absorbs at ${staining.absorbance}`, staining.stainVector && `vector ${stainText({ vector: staining.stainVector })}`].filter(Boolean).join(" · ")]);
  for (const b of kind.behaviours) {
    if (b.type === BehaviourType.Relates) {
      rows.push([
        b.relation?.label ?? "Relates",
        b.perEntity || !b.target ? (
          <span key={`rel:${b.id}`}>Each one its own</span>
        ) : (
          <KindLink key={`rel:${b.id}`} kind={b.target} />
        ),
      ]);
      continue;
    }
    if (b.type === BehaviourType.Expires && !b.perEntity) rows.push(["Expires", <Expiry key="expires" on={b.expiresOn} />]);
    // Where each one is, is its placement; the kind says how they are kept.
    if (b.type === BehaviourType.Storable) rows.push(["Stored", conditionsText(b.storageConditions) ?? "Kept in storage"]);
    if (b.type === BehaviourType.Barcoded) rows.push(["Barcodes", `${symbologyText(b.barcodeSymbology)}: each one carries its own`]);
    if (b.type === BehaviourType.Orderable && b.offer)
      rows.push([
        "Ordered from",
        b.offer.url ? (
          <button key={`offer:${b.id}`} type="button" className="text-left hover:underline" onClick={() => openInBrowser(b.offer!.url!)}>
            {offerText(b.offer)}
          </button>
        ) : (
          offerText(b.offer)
        ),
      ]);
    if (b.perEntity)
      rows.push([
        `${EACH_WORD[b.type]} each its own`,
        <span key={`each:${b.type}`}>
          Different for each, in <span className="font-medium">{keyLabel(b.attribute ?? "")}</span>
        </span>,
      ]);
  }
  return rows;
};

/** What each entity of the kind records, as declared. */
export const KindAttributes = ({ kind }: { kind: DetailEntityKindFragment }) =>
  kind.attributes.length > 0 && (
    <ul className="flex flex-col gap-0.5">
      {kind.attributes.map((a) => (
        <li key={a.key} title={a.description ?? undefined}>
          <span className={a.label ? undefined : "font-mono"}>{columnLabel(a)}</span>{" "}
          <span className="text-muted-foreground">
            {a.choices?.length ? a.choices.map((c) => c.label?.trim() || c.value).join(" · ") : a.type.toLowerCase()}
            {a.unit && ` (${formatUnit(a.unit) ?? a.unit})`}
          </span>
        </li>
      ))}
    </ul>
  );

export const EntityKindPage = asDetailQueryRoute(useGetEntityKindQuery, ({ data }) => {
  const kind = data.entityKind;
  const { openDialog } = useDialog();
  // A reagent has a page of its own; a link to it as a kind lands there.
  if (kind.category === KindCategory.Reagent) return <Navigate to={reagentLink(kind.id)} replace />;
  // A kind of another category can still act as one (an expressed GFP is a structure): it gets the drawing too.
  const type = reagentTypeOf(kind);
  const acts = type !== "other";
  return (
    <MikroEntityKind.ModelPage
      object={kind}
      title={kind.label}
      help={MIKRO_HELP.entityKind}
      crumbs={{ [kind.id]: kind.label }}
      actions={<MikroEntityKind.Actions object={kind} />}
      pageActions={
        <>
          <Button variant="outline" size="sm" onClick={() => openDialog("editentitykind", { kind }, { size: "medium" })}>
            <Pencil className="mr-1 h-3 w-3" /> Edit
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to={kindSchemaLink(kind.id)}>
              <Columns3 className="mr-1 h-3 w-3" /> Schema
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to={kindDataLink(kind.id)}>
              <Database className="mr-1 h-3 w-3" /> Data
            </Link>
          </Button>
          <PinKindButton kind={kind} />
          <MikroEntityKind.ObjectButton alwaysShow object={kind} />
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={kind.label}
            description={kind.description}
            lead={
              <>
                {acts && <ReagentOverview kind={kind} type={type} />}
                <KindStructureInfo smiles={kind.smiles} />
              </>
            }
            rows={[
              ["Key", <span key="key" className="font-mono">{kind.key}</span>],
              ["Category", `${CATEGORY_LABEL[kind.category]}: ${CATEGORY_HINT[kind.category]}`],
              // What the drawing above shows is not repeated as text.
              ...reagentRows(kind).filter(([label]) => !(acts && DRAWN_ROWS.has(label))),
              ["Attributes", <KindAttributes key="attributes" kind={kind} />],
              // What its things hold; declared on the schema page.
              ["Contains", kind.contains.length > 0 && <KindContainsList key="contains" kind={kind} />],
              ["Listed in", kind.identifiers.length > 0 && <span key="listed" className="flex flex-wrap gap-1"><ListedIn identifiers={kind.identifiers} /></span>],
              ["Made", <When key="made" at={kind.createdAt} />],
            ]}
          />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="EntityKindDetail"
    >
      <PageBody>
        <ObjectHeader
          tile={acts ? <GlyphTile icon={REAGENT_ICON[type]} size="lg" /> : <KindTile kind={kind} size="lg" />}
          title={kind.label}
          chips={
            <>
              <Chip>{acts ? REAGENT_LABEL[type] : CATEGORY_LABEL[kind.category]}</Chip>
              <IdChip value={kind.key} />
              <ListedIn identifiers={kind.identifiers} />
              <KindTags kind={kind} />
            </>
          }
        />
        {/* What a shape can mark on one: its features, by the tools that may draw them. */}
        {kind.category === KindCategory.Structure && <KindFeaturesPanel kind={kind} quiet />}
        <KindDna kind={kind} />
        <KindEntityTable kind={kind} />
      </PageBody>
    </MikroEntityKind.ModelPage>
  );
});

export default EntityKindPage;
