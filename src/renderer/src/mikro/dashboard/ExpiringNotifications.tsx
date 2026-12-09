import { useReportNotificationCount } from "@/core/dashboard/notificationCount";
import { MikroEntity } from "@/core/linkers";
import { cn } from "@/core/util/utils";
import { CalendarClock } from "lucide-react";
import { useGetExpiringEntitiesQuery } from "../api/graphql";
import { expiryOf, soonBefore } from "../components/entity/expiryDates";

/**
 * What expires within thirty days, or already has, soonest first: under
 * "Needs you" on the home page. Any kind that EXPIRES counts, whatever its
 * category. Clearing a lot's date (used up, thrown away) takes it off.
 */
export const ExpiringNotifications = () => {
  const { data } = useGetExpiringEntitiesQuery({
    variables: { before: soonBefore(), pagination: { limit: 20 } },
    fetchPolicy: "cache-and-network",
  });
  const rows = data?.entities ?? [];
  useReportNotificationCount("mikro.expiring", rows.length);

  return (
    <>
      {rows.map((entity) => {
        const { text, tone } = expiryOf(entity.expiresOn!);
        return (
          <MikroEntity.DetailLink
            key={entity.id}
            object={entity}
            className="flex items-start gap-2 rounded-lg bg-muted/50 p-2 transition-colors hover:bg-muted"
          >
            <CalendarClock className={cn("mt-0.5 h-3 w-3 shrink-0", tone === "expired" ? "text-destructive" : "text-muted-foreground")} />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-foreground">
                {entity.name} <span className="font-normal text-muted-foreground">· {entity.kind.label}</span>
              </p>
              <p className={cn("text-xs", tone === "expired" ? "text-destructive" : "text-muted-foreground")}>{text}</p>
            </div>
          </MikroEntity.DetailLink>
        );
      })}
    </>
  );
};
