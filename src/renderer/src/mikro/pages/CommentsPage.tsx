import { CommentFeedRow } from "@/core/comments/CommentFeedRow";
import { useSelf } from "@/core/connection/useSelf";
import { PageLayout } from "@/core/layout/PageLayout";
import { Sidebars } from "@/core/layout/Sidebars";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { Input } from "@/core/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { parseAsString, parseAsStringLiteral, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { useDebounce } from "@uidotdev/usehooks";
import { useMemo, useState } from "react";
import { type CommentFilter, useMikroCommentFeedQuery } from "../api/graphql";
import { KnowledgeNavSidebar } from "../components/sidebars/KnowledgeNavSidebar";
import { MIKRO_HELP } from "../help";

const PAGE = 30;

const STATES = ["open", "resolved", "all"] as const;
const WHO = ["everyone", "mine", "mentioning"] as const;

const STATE_LABEL: Record<(typeof STATES)[number], string> = { open: "Open", resolved: "Resolved", all: "Open and resolved" };
const WHO_LABEL: Record<(typeof WHO)[number], string> = { everyone: "By anyone", mine: "By me", mentioning: "Mentioning me" };

/** What was said lately anywhere in mikro, newest first; each row opens what it is on. */
const CommentsPage = () => {
  const [state, setState] = useQueryState("state", parseAsStringLiteral(STATES));
  const [who, setWho] = useQueryState("who", parseAsStringLiteral(WHO));
  const [query, setQuery] = useQueryState("q", parseAsString);
  const [text, setText] = useState(query ?? "");
  const search = useDebounce(text.trim(), 300);
  const [limit, setLimit] = useState(PAGE);
  const { userId } = useSelf();

  const filters = useMemo<CommentFilter>(
    () => ({
      resolved: (state ?? "open") === "all" ? undefined : (state ?? "open") === "resolved",
      author: who === "mine" ? (userId ?? undefined) : undefined,
      mentions: who === "mentioning" ? (userId ?? undefined) : undefined,
      search: search || undefined,
    }),
    [state, who, userId, search],
  );
  const { data, loading, error } = useMikroCommentFeedQuery({ variables: { filters, limit }, fetchPolicy: "cache-and-network" });
  const comments = data?.comments ?? [];
  const total = data?.commentCount ?? 0;

  return (
    <PageLayout
      title="Comments"
      help={MIKRO_HELP.comments}
      // A Knowledge page: the same navigation as the Specimens, Structures and Reagents.
      sidebars={
        <Sidebars defaultTab="Pages">
          <Sidebars.Tab label="Pages">
            <KnowledgeNavSidebar />
          </Sidebars.Tab>
        </Sidebars>
      }
      pageActions={
        <div className="flex items-center gap-2">
          <Input
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setQuery(event.target.value.trim() || null);
              setLimit(PAGE);
            }}
            placeholder="Search comments…"
            className="h-8 w-48"
          />
          <Select value={who ?? "everyone"} onValueChange={(value) => { setWho(value === "everyone" ? null : (value as (typeof WHO)[number])); setLimit(PAGE); }}>
            <SelectTrigger className="h-8 w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WHO.map((option) => (
                <SelectItem key={option} value={option}>
                  {WHO_LABEL[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={state ?? "open"} onValueChange={(value) => { setState(value === "open" ? null : (value as (typeof STATES)[number])); setLimit(PAGE); }}>
            <SelectTrigger className="h-8 w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATES.map((option) => (
                <SelectItem key={option} value={option}>
                  {STATE_LABEL[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col p-4">
        {error && !data && <ErrorNote error={error} title="Couldn't load the comments" />}
        {comments.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">
            {loading ? "Loading…" : search || who || state ? "No comment matches." : "Nothing has been said yet. Comments made on any entity, kind, protocol or dataset show here."}
          </p>
        ) : (
          <div className="flex flex-col gap-5">
            {comments.map((comment) => (
              <CommentFeedRow key={comment.id} comment={comment} />
            ))}
          </div>
        )}
        {comments.length < total && (
          <Button variant="ghost" size="sm" className="mt-2 self-start text-xs" disabled={loading} onClick={() => setLimit(limit + PAGE)}>
            Show older ({total - comments.length} more)
          </Button>
        )}
      </div>
    </PageLayout>
  );
};

export default CommentsPage;
