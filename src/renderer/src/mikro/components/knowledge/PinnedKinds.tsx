import { HomeSection } from "@/core/layout/ModuleHome";
import { MikroEntityKind } from "@/core/linkers";
import { Pin } from "lucide-react";
import { usePinnedEntityKindsQuery } from "../../api/graphql";
import { CATEGORY_LABEL } from "../entity/categories";
import { KindTile } from "../entity/kindIcons";

/**
 * The kinds the user pinned, on the Knowledge page beside the pinned projects: per user, so
 * nothing on the page narrows them. A card opens the kind. Nothing pinned draws nothing.
 */
export const PinnedKinds = ({ className }: { className?: string }) => {
  const { data } = usePinnedEntityKindsQuery();
  const kinds = data?.entityKinds ?? [];
  if (kinds.length === 0) return null;

  return (
    <HomeSection
      className={className}
      title={
        <>
          <Pin fill="currentColor" className="h-3 w-3" aria-hidden />
          Pinned kinds
        </>
      }
    >
      <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
        {kinds.map((kind) => (
          <MikroEntityKind.DetailLink
            key={kind.id}
            object={kind}
            className="flex min-w-0 items-center gap-2.5 rounded-xl border border-border/50 bg-muted/20 p-2.5 transition-colors hover:border-primary/30 hover:bg-muted/50"
          >
            <KindTile kind={kind} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium leading-tight text-foreground">{kind.label}</span>
              <span className="block truncate text-xs text-muted-foreground">{CATEGORY_LABEL[kind.category]}</span>
            </span>
          </MikroEntityKind.DetailLink>
        ))}
      </div>
    </HomeSection>
  );
};
