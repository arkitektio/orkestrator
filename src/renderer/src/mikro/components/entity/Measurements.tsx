import { MikroEvent } from "@/core/linkers";
import { EventCategory, type ListInstanceMentionFragment } from "../../api/graphql";
import { dayLabel } from "./entityFacts";
import { featureTag } from "./features";

const CATEGORY_NAME: Record<EventCategory, string> = {
  [EventCategory.Procedure]: "Procedure",
  [EventCategory.Measurement]: "Measurement",
  [EventCategory.Occurrence]: "Occurrence",
};

/** What an event is called: its name, else its protocol's, else what it is. */
export const eventName = (event: { name?: string | null; protocol?: { name: string } | null; category?: EventCategory }) =>
  event.name ?? event.protocol?.name ?? CATEGORY_NAME[event.category ?? EventCategory.Measurement];

/** ` · cortex · Imaging 2026-11-04`: where in its entity data was measured, and by which measurement. */
export const MentionContext = ({ mention }: { mention: Pick<ListInstanceMentionFragment, "feature" | "measurement"> }) => (
  <>
    {featureTag(mention.feature) && <span className="text-muted-foreground"> › {featureTag(mention.feature)}</span>}
    {mention.measurement && (
      <MikroEvent.DetailLink object={mention.measurement} className="text-muted-foreground">
        {" "}
        · {eventName(mention.measurement)} {dayLabel(mention.measurement.start)}
      </MikroEvent.DetailLink>
    )}
  </>
);
