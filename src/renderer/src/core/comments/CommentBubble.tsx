import { RichTextView } from "@/core/richtext/RichText";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import Timestamp from "@/core/ui/timestamp";
import { cn } from "@/core/util/utils";
import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { bodyOf } from "./body";
import { VIEW_MENTION_PLUGINS } from "./mentions";

/** The writer's face, as lok knows them; a blank disc when the service does not say who. */
export const CommentAvatar = ({ author, small }: { author?: string | null; small?: boolean }) =>
  author ? (
    <StructureDisplay identifier="@lok/user" id={author} variant="avatar" className={cn("shrink-0 border shadow-sm", small ? "h-6 w-6" : "h-8 w-8")} />
  ) : (
    <span className={cn("block shrink-0 rounded-full border bg-muted", small ? "h-6 w-6" : "h-8 w-8")} />
  );

/**
 * One comment drawn as the chat draws a message: a bubble beside its writer's
 * face, yours on the right (muted), everyone else's on the left (card), with a
 * tail on the face's side and the time tucked in its corner. `above` goes over
 * the bubble (who, on what), `actions` float on its top edge while hovered,
 * `below` under it (a resolved note, the replies).
 */
export const CommentBubble = ({
  author,
  own,
  descendants,
  text,
  createdAt,
  edited,
  small,
  dimmed,
  above,
  actions,
  below,
  children,
}: {
  author?: string | null;
  own: boolean;
  descendants: unknown;
  text: string;
  createdAt: string;
  edited?: boolean;
  /** A reply: a smaller face and bubble. */
  small?: boolean;
  /** Resolved: read, but out of the way. */
  dimmed?: boolean;
  above?: ReactNode;
  actions?: ReactNode;
  below?: ReactNode;
  /** In place of the body (the editor, while editing). */
  children?: ReactNode;
}) => {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, x: own ? 10 : -10 }}
      animate={{ opacity: 1, y: 0, x: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.7, opacity: { duration: 0.15 } }}
      className={cn("flex w-full flex-col gap-1", own ? "items-end" : "items-start", dimmed && "opacity-60")}
    >
      {above && <div className={cn("flex max-w-full items-center gap-1 px-11 text-xs text-muted-foreground", small && "px-9", own && "justify-end")}>{above}</div>}
      <div className={cn("flex w-full items-end gap-2", own ? "justify-end" : "justify-start")}>
        {!own && <CommentAvatar author={author} small={small} />}
        <div className={cn("group/comment relative min-w-0", children ? "w-full" : "max-w-[85%]")}>
          <div
            className={cn(
              "relative overflow-hidden rounded-xl border border-border/60 shadow-sm",
              own ? "bg-muted" : "bg-card",
              small ? "px-2.5 py-1.5" : "px-3 py-2",
            )}
          >
            {children ?? (
              <>
                {!own && author && !small && (
                  <div className="mb-0.5 truncate text-xs font-semibold">
                    <StructureDisplay identifier="@lok/user" id={author} variant="inline" link />
                  </div>
                )}
                {!own && author && small && (
                  <div className="truncate text-[11px] font-semibold">
                    <StructureDisplay identifier="@lok/user" id={author} variant="inline" link />
                  </div>
                )}
                <RichTextView value={bodyOf(descendants, text)} plugins={VIEW_MENTION_PLUGINS} className={cn("break-words", small && "text-xs")} />
                <div className="-mt-0.5 flex justify-end gap-1 text-[10px] leading-none text-muted-foreground/60">
                  {edited && <span>edited ·</span>}
                  <Timestamp date={createdAt} relative className="tabular-nums" />
                </div>
              </>
            )}
          </div>
          {/* The tail continues the outline on the face's side, as in the chat. */}
          {!children && (
            <span
              aria-hidden
              className={cn(
                "absolute bottom-2.5 h-2.5 w-2.5 rotate-45 border-border/60",
                own ? "-right-1 border-t border-r bg-muted" : "-left-1 border-b border-l bg-card",
              )}
            />
          )}
          {actions && !children && (
            <div
              className={cn(
                "absolute -top-3 z-10 flex items-center gap-0.5 rounded-lg border border-border/60 bg-background p-0.5 opacity-0 shadow-xs transition-opacity group-hover/comment:opacity-100 has-[[data-state=open]]:opacity-100",
                own ? "left-2" : "right-2",
              )}
            >
              {actions}
            </div>
          )}
        </div>
        {own && <CommentAvatar author={author} small={small} />}
      </div>
      {below}
    </motion.div>
  );
};
