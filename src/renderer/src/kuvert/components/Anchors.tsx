import { ObjectButton } from "@/core/smart/ObjectButton";
import { descriptorsOf, structure } from "@/core/smart/structure";
import { cn } from "@/core/util/utils";
import { Calendar, MapPin, Sparkles, User, type LucideIcon } from "lucide-react";
import type { AnchorFragment } from "../api/graphql";

export const ANCHOR = "@kuvert/anchor";

/** An anchor as the smart menu takes it: its kind travels as a descriptor, so actions requiring it match. */
export const anchorStructure = (anchor: AnchorFragment) =>
  structure(ANCHOR, anchor.id, {
    label: anchor.label || anchor.exact,
    descriptors: descriptorsOf(anchor.descriptors),
  });

const ICONS: Record<string, LucideIcon> = { address: MapPin, date: Calendar, person: User };

export const AnchorIcon = ({ kind, className }: { kind: string; className?: string }) => {
  const Icon = ICONS[kind] ?? Sparkles;
  return <Icon className={className} />;
};

/** How a quoted span looks, in the app and (as CSS in `html.ts`) in a mail's frame. */
export const MARK_CLASS = "cursor-pointer rounded-sm bg-yellow-200/80 text-inherit hover:bg-yellow-300 dark:bg-yellow-500/30";

/** A span of a plain-text mail, opening what can be done with its anchor. */
export const AnchorMark = ({ anchor, children }: { anchor: AnchorFragment; children: React.ReactNode }) => (
  <ObjectButton objects={[anchorStructure(anchor)]}>
    <mark className={MARK_CLASS} title={anchor.label || anchor.kind}>
      {children}
    </mark>
  </ObjectButton>
);

/**
 * A mail's anchors as chips under its body: each opens what can be done
 * with it, and they list the anchors whose quote the body does not show.
 */
export const AnchorChips = ({ anchors, className }: { anchors: AnchorFragment[]; className?: string }) => (
  <div className={cn("flex flex-wrap gap-1.5", className)}>
    {anchors.map((anchor) => (
      <ObjectButton key={anchor.id} objects={[anchorStructure(anchor)]}>
        <button
          type="button"
          title={anchor.exact}
          className="flex max-w-64 items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 text-xs hover:bg-muted"
        >
          <AnchorIcon kind={anchor.kind} className="size-3 shrink-0 text-muted-foreground" />
          <span className="truncate">{anchor.label || anchor.exact}</span>
        </button>
      </ObjectButton>
    ))}
  </div>
);
