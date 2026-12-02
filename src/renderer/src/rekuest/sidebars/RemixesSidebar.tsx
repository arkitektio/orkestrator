import { RekuestAgent, RekuestMaterializedBlok } from "@/core/linkers";
import { MaterializedBlokFragment } from "@/rekuest/api/graphql";
import { RemixLink } from "../components/RemixLink";

const Heading = ({ children }: { children: React.ReactNode }) => (
  <h3 className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
    {children}
  </h3>
);

/**
 * Where a blok's content came from and went: an agent's own blok lists the
 * bloks of your own remixed from it; a remix lists the agents' bloks it draws.
 */
export const RemixesSidebar = ({ materializedBlok }: { materializedBlok: MaterializedBlokFragment }) => {
  const from = materializedBlok.blok.remixedFrom;
  const into = materializedBlok.remixes;
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-3">
      {from.length > 0 && (
        <section>
          <Heading>Remixed from</Heading>
          <ul className="flex flex-col">
            {from.map((source) => (
              <li key={source.id} className="rounded-md px-1 py-1 hover:bg-muted/40">
                <RekuestMaterializedBlok.DetailLink object={source} className="block truncate text-sm">
                  {source.name || "Unnamed"}
                </RekuestMaterializedBlok.DetailLink>
                {source.declaredBy && (
                  <RekuestAgent.DetailLink
                    object={source.declaredBy}
                    className="block truncate text-xs text-muted-foreground hover:text-primary"
                  >
                    {source.declaredBy.name}
                  </RekuestAgent.DetailLink>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {into.length > 0 && (
        <section>
          <Heading>Remixed in</Heading>
          <ul className="flex flex-col">
            {into.map((remix) => (
              <li key={remix.id} className="rounded-md px-1 py-1 hover:bg-muted/40">
                <RemixLink remix={remix} className="block truncate text-sm" />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default RemixesSidebar;
