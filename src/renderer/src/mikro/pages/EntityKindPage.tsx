import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { CARD_FRAME_GRID } from "@/core/ui/card-frame";
import { MikroEntityKind } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { Pencil, Plus } from "lucide-react";
import { type DetailEntityKindFragment, KindCategory, useGetClassMentionsQuery, useGetEntitiesQuery, useGetEntityKindQuery, useGetInstanceMentionsQuery } from "../api/graphql";
import { CATEGORY_HINT, CATEGORY_LABEL } from "../components/entity/categories";
import { IdentifierBadges, StructureView } from "../components/entity/KindStructure";
import { MentionSource } from "../components/entity/MentionSource";
import { CategoryTile } from "../components/knowledge/icons";
import { EntityCard } from "../components/cards/KnowledgeCards";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, IdChip, Panel, When } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { MentionTable } from "../components/knowledge/tables";
import { MIKRO_HELP } from "../help";
import { fluorescencesOf } from "../components/entity/behaviours";

/** Channels that show the kind and shapes classified as one. */
const ShownIn = ({ kind }: { kind: string }) => {
  const { data, loading } = useGetClassMentionsQuery({ variables: { filters: { kind }, pagination: { limit: 200 } } });
  return (
    <Panel title="Shown in" count={data?.classMentions.length} flush>
      <RegistryTable
        loading={loading} rows={data?.classMentions}
        rowKey={(mention) => mention.id}
        empty="No channel shows it and no shape is classified as one yet."
        columns={[
          { key: "data", header: "Data", cell: (mention) => <MentionSource source={mention} /> },
          { key: "verb", header: "", className: "w-24", cell: (mention) => <Chip>{mention.verb.toLowerCase()}</Chip> },
        ]}
      />
    </Panel>
  );
};

const Entities = ({ kind, label }: { kind: string; label: string }) => {
  const { openDialog } = useDialog();
  const { data } = useGetEntitiesQuery({ variables: { filters: { kind }, pagination: { limit: 300 } } });
  return (
    <Panel
      title="Entities"
      count={data?.entities.length}
      actions={
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => openDialog("createmikroentity", { kind }, { size: "medium" })}>
          <Plus className="mr-1 h-3 w-3" /> New {label}
        </Button>
      }
    >
      {data && data.entities.length === 0 ? (
        <p className="text-sm text-muted-foreground">No {label} yet.</p>
      ) : (
        <div className={CARD_FRAME_GRID}>
          {(data?.entities ?? []).map((entity) => (
            <EntityCard key={entity.id} item={entity} />
          ))}
        </div>
      )}
    </Panel>
  );
};

/** Data that measures this region of something. */
const Measured = ({ region }: { region: string }) => {
  const { data, loading } = useGetInstanceMentionsQuery({ variables: { filters: { region }, pagination: { limit: 500 } } });
  return (
    <Panel title="Measured in" count={data?.instanceMentions.length} flush>
      <MentionTable loading={loading} rows={data?.instanceMentions} empty="No data names this region yet." />
    </Panel>
  );
};

const KindLink = ({ kind }: { kind: { id: string; label: string } }) => (
  <MikroEntityKind.DetailLink object={kind} className="hover:underline">
    {kind.label}
  </MikroEntityKind.DetailLink>
);

/** What it does as a reagent or dye: the facts channels derive what they show from. */
const reagentRows = (kind: DetailEntityKindFragment): [string, React.ReactNode][] => {
  const rows: [string, React.ReactNode][] = [];
  const links = (kinds: { id: string; label: string }[]) => (
    <span className="flex flex-wrap gap-x-2">
      {kinds.map((k) => (
        <KindLink key={k.id} kind={k} />
      ))}
    </span>
  );
  if (kind.binds.length) rows.push(["Binds", links(kind.binds)]);
  if (kind.bears.length) rows.push(["Bears", links(kind.bears)]);
  for (const glow of fluorescencesOf(kind))
    rows.push(["Fluoresces", `${glow.excitation ?? "?"} → ${glow.emission} (excitation → emission)`]);
  if (kind.identifiers.length) rows.push(["Entries", <IdentifierBadges key="entries" identifiers={kind.identifiers} />]);
  return rows;
};

export const EntityKindPage = asDetailQueryRoute(useGetEntityKindQuery, ({ data }) => {
  const kind = data.entityKind;
  const { openDialog } = useDialog();
  const region = kind.category === KindCategory.Region;
  return (
    <MikroEntityKind.ModelPage
      object={kind}
      title={kind.label}
      help={MIKRO_HELP.entityKind}
      actions={<MikroEntityKind.Actions object={kind} />}
      pageActions={
        <>
          <Button variant="outline" size="sm" onClick={() => openDialog("editentitykind", { kind }, { size: "medium" })}>
            <Pencil className="mr-1 h-3 w-3" /> Edit
          </Button>
          <MikroEntityKind.ObjectButton alwaysShow object={kind} />
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={kind.label}
            description={kind.description}
            rows={[
              ["Key", <span key="key" className="font-mono">{kind.key}</span>],
              ["Category", `${CATEGORY_LABEL[kind.category]}: ${CATEGORY_HINT[kind.category]}`],
              ...reagentRows(kind),
              [
                "Attributes",
                kind.attributes.length > 0 && (
                  <ul key="attributes" className="flex flex-col gap-0.5">
                    {kind.attributes.map((a) => (
                      <li key={a.key}>
                        <span className="font-mono">{a.key}</span>{" "}
                        <span className="text-muted-foreground">
                          {a.choices?.length ? a.choices.join(" · ") : a.type.toLowerCase()}
                          {a.unit && ` (${a.unit})`}
                        </span>
                      </li>
                    ))}
                  </ul>
                ),
              ],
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
          tile={<CategoryTile category={kind.category} size="lg" />}
          title={kind.label}
          trail={<MikroEntityKind.ListLink className="hover:text-foreground hover:underline">Entity Kinds</MikroEntityKind.ListLink>}
          chips={
            <>
              <Chip>{CATEGORY_LABEL[kind.category]}</Chip>
              <IdChip value={kind.key} />
            </>
          }
        >
          {kind.description && <p className="line-clamp-2 max-w-prose text-sm text-muted-foreground">{kind.description}</p>}
        </ObjectHeader>
        {kind.smiles && (
          <Panel title="Structure">
            <StructureView smiles={kind.smiles} />
          </Panel>
        )}
        {region ? <Measured region={kind.id} /> : <Entities kind={kind.id} label={kind.label} />}
        <ShownIn kind={kind.id} />
      </PageBody>
    </MikroEntityKind.ModelPage>
  );
});

export default EntityKindPage;
