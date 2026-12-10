import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroEntityKind } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { Pencil, Sparkles } from "lucide-react";
import { Navigate } from "react-router-dom";
import { KindCategory, useGetEntityKindQuery } from "../api/graphql";
import { KindEntityTable } from "../components/entity/KindEntityTable";
import { ArchivedColumns } from "../components/entity/ArchivedColumns";
import { StructureView } from "../components/entity/KindStructure";
import { MoleculeView3D } from "../components/entity/molecule3d/MoleculeView3D";
import { ListedIn, ReagentOverview } from "../components/entity/ReagentOverview";
import { GlyphTile, REAGENT_ICON } from "../components/entity/reagentIcons";
import { REAGENT_LABEL, reagentTypeOf } from "../components/entity/reagentTypes";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, IdChip, Panel, When } from "../components/knowledge/parts";
import { KindTags } from "../components/entity/KindTags";
import { MIKRO_HELP } from "../help";
import { KindAttributes, reagentRows, ShownIn } from "./EntityKindPage";
import { PinKindButton } from "../components/entity/PinKindButton";

/**
 * One reagent: what it does (what it carries, what it binds, where it fluoresces),
 * its structure in 3D and on paper for a small molecule, its lots and preps,
 * and the channels that show it. A reagent is a kind of
 * the reagent category; any other kind opened here goes to its kind page.
 */
export const ReagentPage = asDetailQueryRoute(useGetEntityKindQuery, ({ data }) => {
  const kind = data.entityKind;
  const { openDialog } = useDialog();
  if (kind.category !== KindCategory.Reagent) return <Navigate to={MikroEntityKind.linkBuilder(kind.id)} replace />;
  const type = reagentTypeOf(kind);
  return (
    <MikroEntityKind.ModelPage
      object={kind}
      title={kind.label}
      help={MIKRO_HELP.reagent}
      crumbs={{ [kind.id]: kind.label }}
      actions={<MikroEntityKind.Actions object={kind} />}
      pageActions={
        <>
          <Button variant="outline" size="sm" onClick={() => openDialog("editentitykind", { kind }, { size: "medium" })}>
            <Pencil className="mr-1 h-3 w-3" /> Edit
          </Button>
          <Button variant="outline" size="sm" onClick={() => openDialog("addbehaviour", { kind: kind.id })}>
            <Sparkles className="mr-1 h-3 w-3" /> Add behaviour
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
            rows={[
              ["Type", REAGENT_LABEL[type]],
              ["Key", <span key="key" className="font-mono">{kind.key}</span>],
              ...reagentRows(kind),
              ["Each lot records", kind.attributes.length > 0 && <KindAttributes key="attributes" kind={kind} />],
              ["Listed in", kind.identifiers.length > 0 && <span key="listed" className="flex flex-wrap gap-1"><ListedIn identifiers={kind.identifiers} /></span>],
              ["Made", <When key="made" at={kind.createdAt} />],
            ]}
          />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="ReagentDetail"
    >
      <PageBody>
        <ObjectHeader
          tile={<GlyphTile icon={REAGENT_ICON[type]} size="lg" />}
          title={kind.label}
          chips={
            <>
              <Chip>{REAGENT_LABEL[type]}</Chip>
              <IdChip value={kind.key} />
              <ListedIn identifiers={kind.identifiers} />
              <KindTags kind={kind} />
            </>
          }
        >
          {kind.description && <p className="line-clamp-2 max-w-prose text-sm text-muted-foreground">{kind.description}</p>}
        </ObjectHeader>
        <ReagentOverview kind={kind} type={type} />
        {kind.smiles && (
          <Panel title="Structure">
            <div className="flex flex-wrap items-start gap-4">
              <div className="min-w-64 flex-1">
                <MoleculeView3D smiles={kind.smiles} height={280} />
              </div>
              <StructureView smiles={kind.smiles} />
            </div>
          </Panel>
        )}
        <KindEntityTable kind={kind} title="Lots and preps" one="lot" />
        <ArchivedColumns kind={kind} />
        <ShownIn kind={kind.id} />
      </PageBody>
    </MikroEntityKind.ModelPage>
  );
});

export default ReagentPage;
