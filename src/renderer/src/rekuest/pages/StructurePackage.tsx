import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { RekuestInterface, RekuestStructurePackage } from "@/core/linkers";
import { useGetStructurePackageQuery } from "@/rekuest/api/graphql";
import { ArrowRight, Package, Plug } from "lucide-react";
import {
  DetailHeader,
  MetaChip,
  Section,
  ServiceChip,
  StructureTile,
  TILE_CLASS,
  TileGrid,
  TileIcon,
} from "../components/structure/parts";
import { REKUEST_HELP } from "../help";

const byName = <T extends { key: string; label?: string | null }>(a: T, b: T) =>
  (a.label || a.key).localeCompare(b.label || b.key);

/** One package: the structures and interfaces it declares. */
export const TPage = asDetailQueryRoute(useGetStructurePackageQuery, ({ data }) => {
  const pkg = data.structurePackage;
  const structures = [...pkg.structures].sort(byName);
  const interfaces = [...pkg.interfaces].sort(byName);

  return (
    <RekuestStructurePackage.ModelPage
      title={`@${pkg.key}`}
      help={REKUEST_HELP.structurePackage}
      object={pkg}
      sidebars={
        <Sidebars>
          <Sidebars.Tab label="Knowledge">
            <RekuestStructurePackage.Knowledge object={pkg} />
          </Sidebars.Tab>
        </Sidebars>
      }
    >
      <div className="flex w-full flex-col gap-8 p-6">
        <DetailHeader
          icon={<Package />}
          title={<span className="font-mono">@{pkg.key}</span>}
          meta={
            <>
              {pkg.service && <ServiceChip service={pkg.service} />}
              <MetaChip>
                {structures.length} structure{structures.length === 1 ? "" : "s"}
              </MetaChip>
              {interfaces.length > 0 && (
                <MetaChip>
                  {interfaces.length} interface{interfaces.length === 1 ? "" : "s"}
                </MetaChip>
              )}
            </>
          }
        />

        {structures.length > 0 && (
          <Section title="Structures" count={structures.length}>
            <TileGrid>
              {structures.map((structure) => (
                <StructureTile
                  key={structure.id}
                  structure={structure}
                  hideService={!!pkg.service && structure.service?.id === pkg.service.id}
                />
              ))}
            </TileGrid>
          </Section>
        )}

        {interfaces.length > 0 && (
          <Section title="Interfaces" count={interfaces.length}>
            <TileGrid>
              {interfaces.map((item) => (
                <RekuestInterface.Smart key={item.id} object={item}>
                  <RekuestInterface.DetailLink object={item} className="block h-full hover:text-foreground">
                    <span className={TILE_CLASS}>
                      <TileIcon>
                        <Plug />
                      </TileIcon>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="flex items-center gap-1 text-sm font-medium leading-tight">
                          <span className="truncate">{item.key}</span>
                          <ArrowRight className="h-3 w-3 shrink-0 -translate-x-1 opacity-0 transition-all group-hover/tile:translate-x-0 group-hover/tile:opacity-100" />
                        </span>
                        <span className="truncate font-mono text-[11px] text-muted-foreground">
                          {item.identifier}
                        </span>
                      </span>
                    </span>
                  </RekuestInterface.DetailLink>
                </RekuestInterface.Smart>
              ))}
            </TileGrid>
          </Section>
        )}

        {structures.length === 0 && interfaces.length === 0 && (
          <p className="text-sm text-muted-foreground">Nothing in this package is used yet.</p>
        )}
      </div>
    </RekuestStructurePackage.ModelPage>
  );
});

export default TPage;
