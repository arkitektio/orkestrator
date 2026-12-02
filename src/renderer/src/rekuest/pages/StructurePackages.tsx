import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { RekuestStructurePackage } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { CollapsibleSearch } from "@/core/ui/collapsible-search";
import { Skeleton } from "@/core/ui/skeleton";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { useListStructurePackageQuery } from "@/rekuest/api/graphql";
import { ArrowRight, Package, Server } from "lucide-react";
import { TILE_CLASS, TileGrid, TileIcon } from "../components/structure/parts";
import { REKUEST_HELP } from "../help";

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The packages that declare structures and interfaces, one tile each. */
const Page = () => {
  const [search, setSearch] = useQueryState("search", parseAsString.withDefault(""));
  const { data, previousData, error, refetch } = useListStructurePackageQuery({
    variables: { search: search || undefined, pagination: { limit: 200, offset: 0 } },
    fetchPolicy: "cache-and-network",
  });
  const packages = (data ?? previousData)?.structurePackages;
  const sorted = packages ? [...packages].sort((a, b) => a.key.localeCompare(b.key)) : undefined;

  return (
    <RekuestStructurePackage.ListPage
      title="Structure Packages"
      help={REKUEST_HELP.structurePackages}
      pageActions={
        <CollapsibleSearch
          alwaysShow
          value={search}
          onChange={(value) => setSearch(value || null)}
          placeholder="Search packages…"
        />
      }
    >
      <div className="flex w-full flex-col gap-6 p-6">
        {error && !sorted ? (
          <QueryError error={error} onRetry={() => refetch()} />
        ) : !sorted ? (
          <TileGrid>
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-20 rounded-xl" />
            ))}
          </TileGrid>
        ) : sorted.length === 0 ? (
          <div className="flex flex-col items-start gap-3 text-sm text-muted-foreground">
            {search ? (
              <>
                <p>No package matches “{search}”.</p>
                <Button variant="outline" size="sm" onClick={() => setSearch(null)}>
                  Clear search
                </Button>
              </>
            ) : (
              <p>No packages yet. One appears once an app registers an action that uses one of its structures.</p>
            )}
          </div>
        ) : (
          <TileGrid>
            {sorted.map((pkg) => (
              <RekuestStructurePackage.Smart key={pkg.id} object={pkg}>
                <RekuestStructurePackage.DetailLink object={pkg} className="block h-full hover:text-foreground">
                  <span className={TILE_CLASS}>
                    <TileIcon>
                      <Package />
                    </TileIcon>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-center gap-1 font-mono text-sm font-medium leading-tight">
                        <span className="truncate">@{pkg.key}</span>
                        <ArrowRight className="h-3 w-3 shrink-0 -translate-x-1 opacity-0 transition-all group-hover/tile:translate-x-0 group-hover/tile:opacity-100" />
                      </span>
                      <span className="mt-1 text-xs text-muted-foreground">
                        {[
                          pkg.structures.length > 0 && count(pkg.structures.length, "structure"),
                          pkg.interfaces.length > 0 && count(pkg.interfaces.length, "interface"),
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Empty"}
                      </span>
                      {pkg.service && (
                        <span className="mt-2 inline-flex items-center gap-1 text-[11px] text-muted-foreground/80">
                          <Server className="h-3 w-3" />
                          {pkg.service.name}
                        </span>
                      )}
                    </span>
                  </span>
                </RekuestStructurePackage.DetailLink>
              </RekuestStructurePackage.Smart>
            ))}
          </TileGrid>
        )}
      </div>
    </RekuestStructurePackage.ListPage>
  );
};

export default Page;
