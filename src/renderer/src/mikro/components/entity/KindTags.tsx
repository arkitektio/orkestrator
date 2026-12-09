import { reportErrorAs } from "@/core/notify";
import { Input } from "@/core/ui/input";
import { useDebounce } from "@uidotdev/usehooks";
import { Plus, X } from "lucide-react";
import { useId, useState } from "react";
import { useRoleMentionOptionsQuery, useUpdateEntityKindMutation } from "../../api/graphql";

/**
 * The words a kind is filed under (`antibody`, `virus`), as chips with a way
 * to add and take away. Kinds are flat, so a tag is how a protocol says "any
 * antibody": a participant admitting the tag takes every kind carrying it.
 */
export const KindTags = ({ kind }: { kind: { id: string; tags: readonly string[] } }) => {
  const [update, { loading }] = useUpdateEntityKindMutation();
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 200);
  const { data } = useRoleMentionOptionsQuery({ variables: { search }, skip: !adding || search.length < 1 });
  const listId = useId();
  const save = (tags: string[]) => update({ variables: { input: { id: kind.id, tags } } }).catch(reportErrorAs("Couldn't change the tags"));
  const add = () => {
    const tag = text.trim().toLowerCase();
    if (tag && !kind.tags.includes(tag)) void save([...kind.tags, tag]);
    setText("");
    setAdding(false);
  };
  return (
    <>
      {kind.tags.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs">
          #{tag}
          <button type="button" aria-label={`Remove tag ${tag}`} disabled={loading} onClick={() => void save(kind.tags.filter((other) => other !== tag))}>
            <X className="size-3" />
          </button>
        </span>
      ))}
      {adding ? (
        <>
          <Input
            autoFocus
            value={text}
            list={listId}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") add();
              if (event.key === "Escape") setAdding(false);
            }}
            onBlur={() => (text.trim() ? add() : setAdding(false))}
            placeholder="antibody"
            aria-label="New tag"
            className="h-6 w-32 text-xs"
          />
          <datalist id={listId}>
            {(data?.kindTags ?? []).map(({ tag }) => (
              <option key={tag} value={tag} />
            ))}
          </datalist>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          title="File it under a word, like antibody: a protocol can then take any kind tagged so"
          className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-border px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted"
        >
          <Plus className="size-3" /> Tag
        </button>
      )}
    </>
  );
};
