import { RekuestBlok, RekuestMaterializedBlok } from "@/core/linkers";
import { RemixOfFragment } from "@/rekuest/api/graphql";

/** A blok remixed from an agent's own, opened where it is installed (its source only if it is not). */
export const RemixLink = ({ remix, className }: { remix: RemixOfFragment; className?: string }) => {
  const installed = remix.materializedBloks.at(0);
  return installed ? (
    <RekuestMaterializedBlok.DetailLink object={installed} className={className}>
      {remix.name}
    </RekuestMaterializedBlok.DetailLink>
  ) : (
    <RekuestBlok.DetailLink object={remix} className={className}>
      {remix.name}
    </RekuestBlok.DetailLink>
  );
};
