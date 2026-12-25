import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroEntityKind } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { Columns3, Pencil } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { KindCategory, useGetEntityKindQuery } from "../api/graphql";
import { KindDna } from "../components/entity/dna/DnaPanels";
import { KindEntityTable } from "../components/entity/KindEntityTable";
import { kindSchemaLink } from "../components/entity/links";
import { KindStructureInfo, ListedIn, ReagentOverview } from "../components/entity/ReagentOverview";
import { GlyphTile, REAGENT_ICON } from "../components/entity/reagentIcons";
import { REAGENT_LABEL, reagentTypeOf } from "../components/entity/reagentTypes";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, IdChip, When } from "../components/knowledge/parts";
import { KindTags } from "../components/entity/KindTags";
import { MIKRO_HELP } from "../help";
import { DRAWN_ROWS, KindAttributes, reagentRows, ShownIn } from "./EntityKindPage";
import { PinKindButton } from "../components/entity/PinKindButton";

/**
 * One reagent: its lots and preps take the page; everything else about it is in the
 * sidebar. Info: what it does (what it carries, what it binds, where it fluoresces), its
 * structure in 3D and on paper for a small molecule, and its facts; "Shown in": the
 * channels and shapes that show it. A reagent is a kind of the reagent category; any other
 * kind opened here goes to its kind page.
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
          <Button asChild variant="outline" size="sm">
            <Link to={kindSchemaLink(kind.id)}>
              <Columns3 className="mr-1 h-3 w-3" /> Schema
            </Link>
          </Button>
          <PinKindButton kind={kind} />
          <MikroEntityKind.ObjectButton alwaysShow object={kind} />
        </>
      }
      additionalSidebars={
        <>
          <Sidebars.Tab label="Info">
            <InfoRail
              title={kind.label}
              description={kind.description}
              lead={
                <>
                  <ReagentOverview kind={kind} type={type} />
                  <KindStructureInfo smiles={kind.smiles} />
                </>
              }
              rows={[
                ["Type", REAGENT_LABEL[type]],
                ["Key", <span key="key" className="font-mono">{kind.key}</span>],
                // Binds, carries and fluoresces are drawn above.
                ...reagentRows(kind).filter(([label]) => !DRAWN_ROWS.has(label)),
                ["Each lot records", kind.attributes.length > 0 && <KindAttributes key="attributes" kind={kind} />],
                ["Listed in", kind.identifiers.length > 0 && <span key="listed" className="flex flex-wrap gap-1"><ListedIn identifiers={kind.identifiers} /></span>],
                ["Made", <When key="made" at={kind.createdAt} />],
              ]}
            />
          </Sidebars.Tab>
          <Sidebars.Tab label="Shown in">
            <div className="h-full overflow-y-auto p-3">
              <ShownIn kind={kind.id} />
            </div>
          </Sidebars.Tab>
        </>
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
        />
        <KindDna kind={kind} />
        <KindEntityTable kind={kind} title="Lots and preps" one="lot" />
      </PageBody>
    </MikroEntityKind.ModelPage>
  );
});

export default ReagentPage;
