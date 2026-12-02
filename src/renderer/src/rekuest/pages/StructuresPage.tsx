import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { RekuestStructure, RekuestStructurePackage } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { CollapsibleSearch } from "@/core/ui/collapsible-search";
import { Skeleton } from "@/core/ui/skeleton";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { ListStructureFragment, useListStructuresQuery } from "@/rekuest/api/graphql";
import { useMemo } from "react";
import { Section, StructureTile, TileGrid } from "../components/structure/parts";
import { REKUEST_HELP } from "../help";

/** How many structures one answer brings; a server has dozens, not thousands. */
const LIMIT = 300;

/**
 * Every kind of data your apps pass between actions, grouped by the package
 * that declares it. The search goes to the server.
 */
const Page = () => {
  const [search, setSearch] = useQueryState("search", parseAsString.withDefault(""));
  const { data, previousData, error, refetch } = useListStructuresQuery({
    variables: { search: search || undefined, pagination: { limit: LIMIT, offset: 0 } },
    fetchPolicy: "cache-and-network",
  });
  // Keep the last rows while a new search is on its way.
  const structures = (data ?? previousData)?.structures;

  const packages = useMemo(() => {
    const groups = new Map<string, ListStructureFragment[]>();
    for (const structure of structures ?? []) {
      const group = groups.get(structure.package.key);
      if (group) group.push(structure);
      else groups.set(structure.package.key, [structure]);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, members]) => ({
        key,
        members: members.sort((a, b) => (a.label || a.key).localeCompare(b.label || b.key)),
      }));
  }, [structures]);

  return (
    <RekuestStructure.ListPage
      title="Structures"
      help={REKUEST_HELP.structures}
      pageActions={
        <CollapsibleSearch
          alwaysShow
          value={search}
          onChange={(value) => setSearch(value || null)}
          placeholder="Search structures…"
        />
      }
    >
      <div className="flex w-full flex-col gap-8 p-6">
        {error && !structures ? (
          <QueryError error={error} onRetry={() => refetch()} />
        ) : !structures ? (
          <TileGrid>
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="h-20 rounded-xl" />
            ))}
          </TileGrid>
        ) : packages.length === 0 ? (
          <div className="flex flex-col items-start gap-3 text-sm text-muted-foreground">
            {search ? (
              <>
                <p>No structure matches “{search}”.</p>
                <Button variant="outline" size="sm" onClick={() => setSearch(null)}>
                  Clear search
                </Button>
              </>
            ) : (
              <p>
                No structures yet. One appears once an app registers an action that takes or
                returns it, or a service declares that it hosts it.
              </p>
            )}
          </div>
        ) : (
          packages.map(({ key, members }) => (
            <Section
              key={key}
              title={
                <RekuestStructurePackage.DetailLink
                  object={{ id: key }}
                  className="font-mono normal-case tracking-normal hover:text-primary"
                >
                  @{key}
                </RekuestStructurePackage.DetailLink>
              }
              count={members.length}
            >
              <TileGrid>
                {members.map((structure) => (
                  <StructureTile key={structure.id} structure={structure} />
                ))}
              </TileGrid>
            </Section>
          ))
        )}
        {structures && structures.length >= LIMIT && (
          <p className="text-xs text-muted-foreground">
            Showing the first {LIMIT}. Search to narrow them down.
          </p>
        )}
      </div>
    </RekuestStructure.ListPage>
  );
};

export default Page;
