import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { RekuestService } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { CollapsibleSearch } from "@/core/ui/collapsible-search";
import { Skeleton } from "@/core/ui/skeleton";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { useListServicesQuery } from "@/rekuest/api/graphql";
import { matchesWords } from "@/rekuest/lib/service";
import { cn } from "@/core/util/utils";
import { ArrowRight, Radio, Server, Shapes } from "lucide-react";
import { useMemo } from "react";
import { MetaChip, TILE_CLASS, TileGrid, TileIcon } from "../components/structure/parts";
import { REKUEST_HELP } from "../help";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The services of this hub as rekuest knows them: who sends signals and who
 * hosts which structures. The hub has a handful, sent in one answer, so the
 * search narrows them here.
 */
const Page = () => {
  const [search, setSearch] = useQueryState("search", parseAsString.withDefault(""));
  const { data, error, refetch } = useListServicesQuery({ fetchPolicy: "cache-and-network" });
  const services = data?.services;

  const shown = useMemo(
    () =>
      (services ?? [])
        .filter((service) =>
          matchesWords(search, [service.name, service.identifier, service.description]),
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [services, search],
  );

  return (
    <RekuestService.ListPage
      title="Services"
      help={REKUEST_HELP.services}
      pageActions={
        <CollapsibleSearch
          alwaysShow
          value={search}
          onChange={(value) => setSearch(value || null)}
          placeholder="Search services…"
        />
      }
    >
      <div className="flex w-full flex-col p-6">
        {error && !services ? (
          <QueryError error={error} onRetry={() => refetch()} />
        ) : !services ? (
          <TileGrid className="grid-cols-[repeat(auto-fill,minmax(20rem,1fr))]">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-28 rounded-xl" />
            ))}
          </TileGrid>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-start gap-3 text-sm text-muted-foreground">
            {services.length > 0 ? (
              <>
                <p>No service matches “{search}”.</p>
                <Button variant="outline" size="sm" onClick={() => setSearch(null)}>
                  Clear search
                </Button>
              </>
            ) : (
              <p>
                No service has registered with rekuest yet. A service appears here once it
                declares the signals it sends or the structures it hosts.
              </p>
            )}
          </div>
        ) : (
          <TileGrid className="grid-cols-[repeat(auto-fill,minmax(20rem,1fr))]">
            {shown.map((service) => (
              <RekuestService.Smart key={service.id} object={service}>
                <RekuestService.DetailLink object={service} className="block h-full hover:text-foreground">
                  <span className={cn(TILE_CLASS, "p-4")}>
                    <TileIcon className="h-10 w-10 rounded-xl [&_svg]:h-5 [&_svg]:w-5">
                      <Server />
                    </TileIcon>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-center gap-1 text-base font-medium leading-tight">
                        <span className="truncate">{service.name}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 -translate-x-1 opacity-0 transition-all group-hover/tile:translate-x-0 group-hover/tile:opacity-100" />
                      </span>
                      {service.identifier && (
                        <span className="truncate font-mono text-[11px] text-muted-foreground">
                          {service.identifier}
                        </span>
                      )}
                      {service.description && (
                        <span className="mt-1.5 line-clamp-2 text-xs leading-snug text-muted-foreground">
                          {service.description}
                        </span>
                      )}
                      <span className="mt-3 flex flex-wrap gap-1.5">
                        <MetaChip icon={<Shapes />}>
                          {plural(service.structures.length, "structure")}
                        </MetaChip>
                        <MetaChip icon={<Radio />}>{plural(service.signals.length, "signal")}</MetaChip>
                      </span>
                    </span>
                  </span>
                </RekuestService.DetailLink>
              </RekuestService.Smart>
            ))}
          </TileGrid>
        )}
      </div>
    </RekuestService.ListPage>
  );
};

export default Page;
