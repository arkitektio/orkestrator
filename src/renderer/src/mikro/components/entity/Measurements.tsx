import { MikroEntityKind, MikroMeasurementEvent } from "@/core/linkers";
import type { ListInstanceMentionFragment } from "../../api/graphql";
import { dayLabel } from "./entityFacts";

export const measurementName = (measurement: { name?: string | null; protocol?: { name: string } | null }) =>
  measurement.name ?? measurement.protocol?.name ?? "Measurement";

/** ` · cortex · Imaging 2026-11-04`: where in its entity data was measured, and by which measurement. */
export const MentionContext = ({ mention }: { mention: Pick<ListInstanceMentionFragment, "region" | "measurement"> }) => (
  <>
    {mention.region && (
      <MikroEntityKind.DetailLink object={mention.region} className="text-muted-foreground">
        {" "}
        · {mention.region.label}
      </MikroEntityKind.DetailLink>
    )}
    {mention.measurement && (
      <MikroMeasurementEvent.DetailLink object={mention.measurement} className="text-muted-foreground">
        {" "}
        · {measurementName(mention.measurement)} {dayLabel(mention.measurement.start)}
      </MikroMeasurementEvent.DetailLink>
    )}
  </>
);
