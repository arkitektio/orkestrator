import { RichTextView } from "@/core/richtext/RichText";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Button } from "@/core/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/core/ui/dropdown-menu";
import Timestamp from "@/core/ui/timestamp";
import { reportErrorAs } from "@/core/notify";
import { cn } from "@/core/util/utils";
import { Check, ChevronDown, ChevronRight, MoreHorizontal, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { bodyOf, type CommentBody } from "./body";
import { CommentEditor } from "./CommentEditor";
import { VIEW_MENTION_PLUGINS } from "./mentions";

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

const Comment = ({ comment, reply, ...props }: { comment: CommentRow; reply?: boolean } & Who & CommentHandlers) => {
  const { me, canWrite, canModerate, onCreate, onUpdate, onResolve, onDelete } = props;
  const [editing, setEditing] = useState(false);
  const [replying, setReplying] = useState(false);
  const mine = !!me && comment.author === me;
  const mayChange = mine || !!canModerate;
  const resolved = !!comment.resolvedAt;
  const body = bodyOf(comment.descendants, comment.text);

  return (
    <div className={cn("group flex gap-2", reply ? "pt-2" : "py-2")}>
      <div className="shrink-0 pt-0.5">
        {comment.author ? (
          <StructureDisplay identifier="@lok/user" id={comment.author} variant="avatar" className={reply ? "h-5 w-5" : "h-6 w-6"} />
        ) : (
          <span className={cn("block rounded-full bg-muted", reply ? "h-5 w-5" : "h-6 w-6")} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-xs">
          <span className="truncate font-medium">
            {comment.author ? <StructureDisplay identifier="@lok/user" id={comment.author} variant="inline" link /> : "Someone"}
          </span>
          <Timestamp date={comment.createdAt} relative className="shrink-0 text-muted-foreground" />
          {comment.editedAt && <span className="shrink-0 text-muted-foreground">· edited</span>}
          <div className="flex-1" />
          {(canWrite || mayChange) && !editing && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-5 w-5 opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100" aria-label="Comment actions">
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canWrite && !reply && (
                  <DropdownMenuItem
                    onSelect={() => onResolve(comment.id, !resolved).catch(reportErrorAs(resolved ? "Couldn't reopen the comment" : "Couldn't resolve the comment"))}
                  >
                    {resolved ? <RotateCcw className="mr-2 h-3.5 w-3.5" /> : <Check className="mr-2 h-3.5 w-3.5" />}
                    {resolved ? "Reopen" : "Resolve"}
                  </DropdownMenuItem>
                )}
                {mayChange && (
                  <DropdownMenuItem onSelect={() => setEditing(true)}>
                    <Pencil className="mr-2 h-3.5 w-3.5" />
                    Edit
                  </DropdownMenuItem>
                )}
                {mayChange && (
                  <DropdownMenuItem className="text-destructive" onSelect={() => onDelete(comment.id).catch(reportErrorAs("Couldn't delete the comment"))}>
                    <Trash2 className="mr-2 h-3.5 w-3.5" />
                    Delete{comment.replies?.length ? " with its replies" : ""}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        {editing ? (
          <CommentEditor
            className="mt-1"
            initial={body}
            autoFocus
            submitLabel="Save"
            errorTitle="Couldn't save the comment"
            onCancel={() => setEditing(false)}
            onSubmit={(next) => onUpdate(comment.id, next).then(() => setEditing(false))}
          />
        ) : (
          <RichTextView value={body} plugins={VIEW_MENTION_PLUGINS} className="mt-0.5 break-words" />
        )}
        {resolved && !reply && (
          <p className="mt-1 text-xs text-muted-foreground">
            Resolved
            {comment.resolvedBy && (
              <>
                {" by "}
                <StructureDisplay identifier="@lok/user" id={comment.resolvedBy} variant="inline" />
              </>
            )}{" "}
            <Timestamp date={comment.resolvedAt!} relative />
          </p>
        )}
        {!reply && (comment.replies?.length ?? 0) > 0 && (
          <div className="mt-1 border-l-2 pl-3">
            {comment.replies!.map((answer) => (
              <Comment key={answer.id} comment={answer} reply {...props} />
            ))}
          </div>
        )}
        {!reply && canWrite && !editing && (
          replying ? (
            <CommentEditor
              className="mt-2"
              autoFocus
              placeholder="Reply…"
              submitLabel="Reply"
              errorTitle="Couldn't post the reply"
              onCancel={() => setReplying(false)}
              onSubmit={(next) => onCreate(next, comment.id).then(() => setReplying(false))}
            />
          ) : (
            <button type="button" className="mt-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => setReplying(true)}>
              Reply
            </button>
          )
        )}
      </div>
    </div>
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

  return (
    <div className="flex flex-col gap-2 p-3">
      {error}
      {open.length === 0 && resolved.length === 0 ? (
        <p className="text-xs text-muted-foreground">{loading ? "Loading…" : props.canWrite ? "No comments yet. Start the conversation." : "No comments yet."}</p>
      ) : (
        <div className="divide-y">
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
            <div className="divide-y opacity-70">
              {resolved.map((comment) => (
                <Comment key={comment.id} comment={comment} {...props} />
              ))}
            </div>
          )}
        </div>
      )}
      {props.canWrite && <CommentEditor onSubmit={(body) => props.onCreate(body)} />}
    </div>
  );
};
