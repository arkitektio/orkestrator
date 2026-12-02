import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { RekuestService, RekuestStructure, RekuestStructurePackage } from "@/core/linkers";
import { CopyButton } from "@/core/ui/copy-button";
import { InfoList } from "@/core/ui/info-list";
import { useGetStructureQuery } from "@/rekuest/api/graphql";
import { Package, Shapes } from "lucide-react";
import { DeclarationRow } from "../components/automation/DeclarationRow";
import {
  DescriptorTable,
  DetailHeader,
  MetaChip,
  Section,
  SectionLink,
  ServiceChip,
  UsageTiles,
} from "../components/structure/parts";
import { REKUEST_HELP } from "../help";

/** The Actions page narrowed to what takes (`consumes`) or returns (`produces`) a structure. */
const actionsWorkingOn = (identifier: string, dir: "consumes" | "produces") =>
  `/rekuest/actions?structure=${encodeURIComponent(identifier)}&dir=${dir}`;

/**
 * One kind of data: who hosts it, what its objects carry, the signals sent
 * about it, and the actions that take or return it.
 */
export const StructurePage = asDetailQueryRoute(useGetStructureQuery, ({ data }) => {
  const structure = data.structure;
  const name = structure.label || structure.key;
  const takenBy = new Set(structure.inputUsages.map((usage) => usage.action.id)).size;
  const returnedBy = new Set(structure.outputUsages.map((usage) => usage.action.id)).size;

  return (
    <RekuestStructure.ModelPage
      title={name}
      help={REKUEST_HELP.structure}
      object={structure}
      crumbs={{ [structure.id]: name }}
      sidebars={
        <Sidebars sidebarKey="RekuestStructureDetail" defaultTab="Info">
          <Sidebars.Tab label="Info">
            <InfoList
              rows={[
                [
                  "Identifier",
                  <span className="flex min-w-0 items-center gap-1">
                    <span className="truncate font-mono text-xs">{structure.identifier}</span>
                    <CopyButton value={structure.identifier} title="Copy identifier" />
                  </span>,
                ],
                ["Key", <span className="font-mono text-xs">{structure.key}</span>],
                [
                  "Package",
                  <RekuestStructurePackage.DetailLink
                    object={{ id: structure.package.key }}
                    className="font-mono text-xs hover:underline"
                  >
                    @{structure.package.key}
                  </RekuestStructurePackage.DetailLink>,
                ],
                [
                  "Service",
                  structure.service ? (
                    <RekuestService.DetailLink object={structure.service} className="hover:underline">
                      {structure.service.name}
                    </RekuestService.DetailLink>
                  ) : (
                    <span className="text-muted-foreground">Not hosted on this server</span>
                  ),
                ],
                ["Taken by", `${takenBy} action${takenBy === 1 ? "" : "s"}`],
                ["Returned by", `${returnedBy} action${returnedBy === 1 ? "" : "s"}`],
              ]}
            />
          </Sidebars.Tab>
          <Sidebars.Tab label="Knowledge">
            <RekuestStructure.Knowledge object={structure} />
          </Sidebars.Tab>
        </Sidebars>
      }
    >
      <div className="flex w-full flex-col gap-8 p-6">
        <DetailHeader
          icon={<Shapes />}
          title={name}
          identifier={structure.identifier}
          description={structure.description}
          meta={
            <>
              {structure.service && <ServiceChip service={structure.service} />}
              <RekuestStructurePackage.DetailLink
                object={{ id: structure.package.key }}
                className="rounded-full"
              >
                <MetaChip icon={<Package />} className="hover:border-primary/40 hover:text-foreground">
                  @{structure.package.key}
                </MetaChip>
              </RekuestStructurePackage.DetailLink>
              {structure.descriptors.length > 0 && (
                <MetaChip>
                  {structure.descriptors.length} descriptor
                  {structure.descriptors.length === 1 ? "" : "s"}
                </MetaChip>
              )}
            </>
          }
        />

        {structure.inputUsages.length > 0 && (
          <Section
            title="Taken by"
            count={takenBy}
            aside={
              <SectionLink to={actionsWorkingOn(structure.identifier, "consumes")}>
                Open in Actions
              </SectionLink>
            }
          >
            <UsageTiles usages={structure.inputUsages} />
          </Section>
        )}

        {structure.outputUsages.length > 0 && (
          <Section
            title="Returned by"
            count={returnedBy}
            aside={
              <SectionLink to={actionsWorkingOn(structure.identifier, "produces")}>
                Open in Actions
              </SectionLink>
            }
          >
            <UsageTiles usages={structure.outputUsages} />
          </Section>
        )}

        {structure.descriptors.length > 0 && (
          <Section title="Descriptors" count={structure.descriptors.length}>
            <DescriptorTable descriptors={structure.descriptors} />
          </Section>
        )}

        {structure.signals.length > 0 && (
          <Section title="Signals" count={structure.signals.length}>
            <ul className="flex flex-col rounded-xl border border-border/50 p-1">
              {structure.signals.map((declaration) => (
                <DeclarationRow key={declaration.id} declaration={declaration} />
              ))}
            </ul>
          </Section>
        )}

        {structure.inputUsages.length === 0 && structure.outputUsages.length === 0 && (
          <p className="text-sm text-muted-foreground">No action takes or returns it yet.</p>
        )}
      </div>
    </RekuestStructure.ModelPage>
  );
});

export default StructurePage;
