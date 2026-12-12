import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Button } from "@/core/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/core/ui/dropdown-menu";
import Timestamp from "@/core/ui/timestamp";
import { reportErrorAs } from "@/core/notify";
import { cn } from "@/core/util/utils";
import { Check, ChevronDown, ChevronRight, MoreHorizontal, Pencil, Reply, RotateCcw, Trash2 } from "lucide-react";
import React, { useState } from "react";
import { bodyOf, type CommentBody } from "./body";
import { CommentBubble } from "./CommentBubble";
import { CommentEditor } from "./CommentEditor";

/** One comment as every service returns it (`Comment` of arkitekt-service). */
export type CommentRow = {
  id: string;
  /** The Plate value it was written as. */
  descendants: unknown;
  /** The body as plain text: the fallback when `descendants` is no Plate value. */
  text: string;
  createdAt: string;
  editedAt?: string | null;
  resolvedAt?: string | null;
  /** The sub of who wrote it. */
  author?: string | null;
  resolvedBy?: string | null;
  parent?: string | null;
  replies?: readonly CommentRow[];
};

/** What the service lets the thread do; the module binds each to its own mutation. */
export type CommentHandlers = {
  onCreate: (body: CommentBody, parent?: string) => Promise<unknown>;
  onUpdate: (id: string, body: CommentBody) => Promise<unknown>;
  onResolve: (id: string, resolved: boolean) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
};

type Who = {
  /** The signed-in user's sub: their own comments can be edited and deleted. */
  me?: string | null;
  /** May write, reply and resolve. */
  canWrite: boolean;
  /** May edit and delete anyone's (curators, admins). */
  canModerate?: boolean;
};

/** A small button in a bubble's hover bar. */
const BarButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) => (
  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-foreground" title={label} aria-label={label} onClick={onClick}>
    {children}
  </Button>
);

const Comment = ({ comment, reply, ...props }: { comment: CommentRow; reply?: boolean } & Who & CommentHandlers) => {
  const { me, canWrite, canModerate, onCreate, onUpdate, onResolve, onDelete } = props;
  const [editing, setEditing] = useState(false);
  const [replying, setReplying] = useState(false);
  const mine = !!me && comment.author === me;
  const mayChange = mine || !!canModerate;
  const resolved = !!comment.resolvedAt;
  const replies = comment.replies ?? [];

  const actions =
    canWrite || mayChange ? (
      <>
        {canWrite && !reply && (
          <BarButton label="Reply" onClick={() => setReplying(true)}>
            <Reply className="h-3.5 w-3.5" />
          </BarButton>
        )}
        {canWrite && !reply && (
          <BarButton
            label={resolved ? "Reopen" : "Resolve"}
            onClick={() => onResolve(comment.id, !resolved).catch(reportErrorAs(resolved ? "Couldn't reopen the comment" : "Couldn't resolve the comment"))}
          >
            {resolved ? <RotateCcw className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
          </BarButton>
        )}
        {mayChange && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-foreground" aria-label="More">
                <MoreHorizontal className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setEditing(true)}>
                <Pencil className="mr-2 h-3.5 w-3.5" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem className="text-destructive" onSelect={() => onDelete(comment.id).catch(reportErrorAs("Couldn't delete the comment"))}>
                <Trash2 className="mr-2 h-3.5 w-3.5" />
                Delete{replies.length ? " with its replies" : ""}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </>
    ) : undefined;

  return (
    <CommentBubble
      author={comment.author}
      own={mine}
      descendants={comment.descendants}
      text={comment.text}
      createdAt={comment.createdAt}
      edited={!!comment.editedAt}
      small={reply}
      dimmed={resolved && !reply}
      actions={actions}
      below={
        !reply && (resolved || replies.length > 0 || replying) ? (
          <div className={cn("flex w-full flex-col gap-2", mine ? "items-end pr-10" : "items-start pl-10")}>
            {resolved && (
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                <Check className="h-3 w-3" />
                Resolved
                {comment.resolvedBy && (
                  <>
                    {" by "}
                    <StructureDisplay identifier="@lok/user" id={comment.resolvedBy} variant="inline" />
                  </>
                )}{" "}
                <Timestamp date={comment.resolvedAt!} relative />
              </span>
            )}
            {replies.length > 0 && (
              <div className={cn("flex w-full flex-col gap-2 border-border/60", mine ? "border-r-2 pr-2" : "border-l-2 pl-2")}>
                {replies.map((answer) => (
                  <Comment key={answer.id} comment={answer} reply {...props} />
                ))}
              </div>
            )}
            {replying && (
              <CommentEditor
                className="w-full"
                compact
                autoFocus
                placeholder="Reply…"
                submitLabel="Reply"
                errorTitle="Couldn't post the reply"
                onCancel={() => setReplying(false)}
                onSubmit={(next) => onCreate(next, comment.id).then(() => setReplying(false))}
              />
            )}
          </div>
        ) : undefined
      }
    >
      {editing ? (
        <CommentEditor
          compact
          initial={bodyOf(comment.descendants, comment.text)}
          autoFocus
          submitLabel="Save"
          errorTitle="Couldn't save the comment"
          onCancel={() => setEditing(false)}
          onSubmit={(next) => onUpdate(comment.id, next).then(() => setEditing(false))}
        />
      ) : undefined}
    </CommentBubble>
  );
};

/**
 * The threads on one object, oldest first, each with its replies; resolved
 * ones folded away below. A box to start a thread for whoever may write. The
 * service owns the queries: a module binds `CommentHandlers` to its own
 * mutations and passes the rows (`CommentRow`), as the trash grid does.
 */
export const CommentThread = ({
  comments,
  loading,
  error,
  ...props
}: {
  comments?: readonly CommentRow[];
  loading?: boolean;
  error?: React.ReactNode;
} & Who &
  CommentHandlers) => {
  const [showResolved, setShowResolved] = useState(false);
  const open = (comments ?? []).filter((comment) => !comment.resolvedAt);
  const resolved = (comments ?? []).filter((comment) => comment.resolvedAt);

  // The threads scroll; the composer stays at the foot of the tab, as in the chat.
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
      {error}
      {open.length === 0 && resolved.length === 0 ? (
        <p className="text-xs text-muted-foreground">{loading ? "Loading…" : props.canWrite ? "No comments yet. Start the conversation." : "No comments yet."}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {open.map((comment) => (
            <Comment key={comment.id} comment={comment} {...props} />
          ))}
        </div>
      )}
      {resolved.length > 0 && (
        <div>
          <button
            type="button"
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => setShowResolved((shown) => !shown)}
          >
            {showResolved ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            {resolved.length} resolved
          </button>
          {showResolved && (
            <div className="mt-3 flex flex-col gap-4">
              {resolved.map((comment) => (
                <Comment key={comment.id} comment={comment} {...props} />
              ))}
            </div>
          )}
        </div>
      )}
      </div>
      {props.canWrite && (
        <div className="shrink-0 p-3 pt-1">
          <CommentEditor collapsible onSubmit={(body) => props.onCreate(body)} />
        </div>
      )}
    </div>
  );
};
