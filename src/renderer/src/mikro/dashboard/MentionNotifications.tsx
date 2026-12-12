import { useReportNotificationCount } from "@/core/dashboard/notificationCount";
import { SmartLink } from "@/core/smart/builder";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { MessageSquare } from "lucide-react";
import { useMikroMentionsQuery } from "../api/graphql";

/**
 * Open comments in mikro that mention the member, newest first: under "Needs
 * you" on the home page. A row opens what the comment is on (its Comments tab
 * holds the thread); resolving the thread takes it off.
 */
export const MentionNotifications = () => {
  const { data } = useMikroMentionsQuery({ fetchPolicy: "cache-and-network" });
  const rows = (data?.mentioningMe ?? []).filter((comment) => comment.identifier);
  useReportNotificationCount("mikro.mentions", rows.length);

  return (
    <>
      {rows.map((comment) => (
        <SmartLink
          key={comment.id}
          identifier={comment.identifier!}
          object={comment.object}
          className="flex items-start gap-2 rounded-lg bg-muted/50 p-2 transition-colors hover:bg-muted"
        >
          <MessageSquare className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <p className="truncate text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {comment.author ? <StructureDisplay identifier="@lok/user" id={comment.author} variant="inline" /> : "Someone"}
              </span>{" "}
              mentioned you on{" "}
              <StructureDisplay identifier={comment.identifier!} id={comment.object} variant="inline" fallback="something" />
            </p>
            <p className="truncate text-xs text-muted-foreground">{comment.text}</p>
          </div>
        </SmartLink>
      ))}
    </>
  );
};
