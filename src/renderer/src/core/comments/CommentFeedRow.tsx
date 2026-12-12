import { useSelf } from "@/core/connection/useSelf";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { CornerDownRight } from "lucide-react";
import { CommentBubble } from "./CommentBubble";
import type { CommentRow } from "./CommentThread";

/** A comment in a feed: who said it, on what (a link to it), when, and what. */
export type FeedComment = Omit<CommentRow, "replies"> & {
  /** The structure of the object it is on (`@mikro/entity`); null when the service does not say. */
  identifier?: string | null;
  /** The id of the object it is on. */
  object: string;
};

/**
 * One row of a service's comments feed, newest first, drawn as the chat draws
 * a message: "on" (or "replied on") the object it is about, which opens it,
 * over the bubble. Yours sit on the right. A resolved one is dimmed. The
 * service owns the query, as with the thread.
 */
export const CommentFeedRow = ({ comment }: { comment: FeedComment }) => {
  const { userId } = useSelf();
  const own = !!userId && comment.author === userId;
  return (
    <CommentBubble
      author={comment.author}
      own={own}
      descendants={comment.descendants}
      text={comment.text}
      createdAt={comment.createdAt}
      edited={!!comment.editedAt}
      dimmed={!!comment.resolvedAt}
      above={
        <>
          {comment.parent && <CornerDownRight className="h-3 w-3 shrink-0" aria-label="A reply" />}
          <span className="shrink-0">{comment.parent ? (own ? "You replied on" : "Reply on") : own ? "You, on" : "On"}</span>
          {comment.identifier ? (
            <span className="min-w-0 truncate font-medium text-foreground">
              <StructureDisplay identifier={comment.identifier} id={comment.object} variant="inline" link fallback="something" />
            </span>
          ) : (
            <span>something</span>
          )}
          {comment.resolvedAt && <span className="shrink-0 rounded-full bg-muted px-1.5">resolved</span>}
        </>
      }
    />
  );
};
