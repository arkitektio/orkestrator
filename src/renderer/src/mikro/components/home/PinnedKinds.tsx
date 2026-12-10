import { HomeSection } from "@/core/layout/ModuleHome";
import { MikroEntityKind } from "@/core/linkers";
import { cn } from "@/core/util/utils";
import { Filter } from "lucide-react";
import { BsPinFill } from "react-icons/bs";
import { usePinnedEntityKindsQuery } from "../../api/graphql";
import { CATEGORY_LABEL } from "../entity/categories";
import { KindTile } from "../entity/kindIcons";
import { useUrlPick } from "../knowledge/filters";

/**
 * The kinds the user pinned, as shortcuts like the pinned projects: per user, so nothing on
 * the page narrows them. A card opens the kind; its funnel narrows the grid above to data
 * from a sample of that kind (the Sample pill's kind), and lifts it again. Nothing pinned
 * draws nothing.
 */
export const PinnedKinds = ({ className }: { className?: string }) => {
  const { data } = usePinnedEntityKindsQuery();
  // The Sample pill's own URL keys: a funnel here is that pill's kind.
  const sampleKind = useUrlPick("sampleKind");
  const sampleEntity = useUrlPick("sampleEntity");
  const kinds = data?.entityKinds ?? [];
  if (kinds.length === 0) return null;

  const narrow = (id: string) => {
    // One of another kind would be left behind, as the pill does.
    if (sampleKind.value !== id) sampleEntity.clear();
    sampleKind.set(sampleKind.value === id ? null : id);
  };

  return (
    <HomeSection
      className={className}
      title={
        <>
          <BsPinFill className="h-3 w-3" aria-hidden />
          Pinned kinds
        </>
      }
    >
      <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
        {kinds.map((kind) => {
          const narrowing = sampleKind.value === kind.id;
          return (
            <div
              key={kind.id}
              className={cn(
                "flex items-center gap-1 rounded-xl border bg-muted/20 p-1 pr-1.5 transition-colors",
                narrowing ? "border-primary/40 bg-primary/5" : "border-border/50 hover:border-primary/30 hover:bg-muted/50",
              )}
            >
              <MikroEntityKind.DetailLink
                object={kind}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5"
              >
                <KindTile kind={kind} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium leading-tight text-foreground">{kind.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">{CATEGORY_LABEL[kind.category]}</span>
                </span>
              </MikroEntityKind.DetailLink>
              <button
                type="button"
                onClick={() => narrow(kind.id)}
                aria-pressed={narrowing}
                aria-label={narrowing ? `Show all data again` : `Show only data from a ${kind.label}`}
                title={narrowing ? "Show all data again" : `Only data from a ${kind.label}`}
                className={cn(
                  "shrink-0 rounded-md p-1.5 transition-colors",
                  narrowing ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Filter className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </HomeSection>
  );
};
