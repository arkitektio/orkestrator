import { useStructureOptions } from "@/core/modules/hooks/useStructureOptions";
import type { StructureOption } from "@/core/modules/host/options";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { cn } from "@/core/util/utils";
import { MentionPlugin } from "@platejs/mention/react";
import type { TElement, TMentionElement, TRange, TText } from "platejs";
import { PlateElement, type PlateEditor, type PlateElementProps } from "platejs/react";
import { useEffect, useRef, useState } from "react";
import { mentionNode, mentionOf } from "./body";

/** A mention while writing: `@name`, one inline unit the caret steps over. */
const EditMention = (props: PlateElementProps<TMentionElement>) => (
  <PlateElement
    {...props}
    as="span"
    className="mx-0.5 inline-block rounded bg-secondary px-1 align-baseline font-medium text-secondary-foreground"
    attributes={{ ...props.attributes, contentEditable: false, draggable: true }}
  >
    {props.children}@{mentionOf(props.element)?.label ?? mentionOf(props.element)?.user}
  </PlateElement>
);

/** A mention as read: the person as lok knows them now, the name written as the fallback. */
const ViewMention = (props: PlateElementProps<TMentionElement>) => {
  const mention = mentionOf(props.element);
  return (
    <PlateElement {...props} as="span" className="inline font-medium" attributes={{ ...props.attributes, contentEditable: false }}>
      {props.children}
      {mention && (
        <span className="text-primary">
          @
          <StructureDisplay identifier="@lok/user" id={mention.user} variant="inline" fallback={<>{mention.label ?? mention.user}</>} />
        </span>
      )}
    </PlateElement>
  );
};

/**
 * Plate's mention node, drawn as a chip. The plugin's own `@` trigger needs its
 * combobox UI; `useMentionPicker` reads the typed `@query` from the text
 * instead, so the trigger stays off.
 */
export const EDIT_MENTION_PLUGINS = [MentionPlugin.configure({ options: { triggerQuery: () => false } }).withComponent(EditMention)];
export const VIEW_MENTION_PLUGINS = [MentionPlugin.withComponent(ViewMention)];

/** An `@query` the caret sits at the end of, in the text it was typed in. */
type MentionQuery = { range: TRange; search: string };

/** The `@query` right before a collapsed caret, if any: `@` at the start or after a space. */
const mentionQueryAt = (editor: PlateEditor): MentionQuery | null => {
  const selection = editor.selection;
  if (!selection || !editor.api.isCollapsed()) return null;
  const { path, offset } = selection.anchor;
  const entry = editor.api.node<TText>(path);
  if (!entry || typeof entry[0].text !== "string") return null;
  const match = /(?:^|\s)@([^\s@]{0,30})$/.exec(entry[0].text.slice(0, offset));
  if (!match) return null;
  const search = match[1];
  return { range: { anchor: { path, offset: offset - search.length - 1 }, focus: { path, offset } }, search };
};

/**
 * Mentioning a person while writing: "@" and a few letters list the members
 * lok knows (the host's `@lok/user` options); without lok, "@" is just text.
 * Wire `track` to the editor's selection and value changes, `onKeyDown` to its
 * content, and draw `picker` inside the relatively positioned `wrapperRef`.
 */
export const useMentionPicker = (editor: PlateEditor) => {
  const searchUsers = useStructureOptions("@lok/user");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState<MentionQuery | null>(null);
  const [options, setOptions] = useState<StructureOption[]>([]);
  const [highlight, setHighlight] = useState(0);
  const [anchor, setAnchor] = useState<{ top: number; left: number } | null>(null);

  const search = query?.search;
  useEffect(() => {
    if (search === undefined || !searchUsers) {
      setOptions([]);
      return;
    }
    let cancelled = false;
    searchUsers({ search })
      .then((found) => {
        if (cancelled) return;
        setOptions(found.slice(0, 8));
        setHighlight(0);
      })
      .catch((error) => console.warn("mention search failed", error));
    return () => {
      cancelled = true;
    };
  }, [search, searchUsers]);

  const track = () => {
    const next = searchUsers ? mentionQueryAt(editor) : null;
    setQuery(next);
    if (!next || !wrapperRef.current) return setAnchor(null);
    const caret = editor.api.toDOMRange(next.range)?.getBoundingClientRect();
    const box = wrapperRef.current.getBoundingClientRect();
    setAnchor(caret ? { top: caret.bottom - box.top + 4, left: Math.max(0, caret.left - box.left) } : null);
  };

  const pick = (option: StructureOption) => {
    if (!query) return;
    editor.tf.select(query.range);
    editor.tf.delete();
    // lok's user id is the user's sub: what kursiv names a person by.
    editor.tf.insertNodes(mentionNode(String(option.value), option.label) as unknown as TElement, { select: true });
    editor.tf.move({ unit: "offset" });
    editor.tf.insertText(" ");
    editor.tf.focus();
    setQuery(null);
  };

  const open = !!query && options.length > 0;

  /** True when the key was the picker's. */
  const onKeyDown = (event: React.KeyboardEvent): boolean => {
    if (!open) return false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlight((at) => (at + step + options.length) % options.length);
      return true;
    }
    if ((event.key === "Enter" || event.key === "Tab") && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      pick(options[Math.min(highlight, options.length - 1)]);
      return true;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setQuery(null);
      return true;
    }
    return false;
  };

  const picker =
    open && anchor ? (
      <div
        role="listbox"
        aria-label="Mention someone"
        className="absolute z-50 min-w-40 max-w-64 rounded-md border bg-popover p-1 text-sm text-popover-foreground shadow-md"
        style={{ top: anchor.top, left: anchor.left }}
      >
        {options.map((option, index) => (
          <div
            key={option.value}
            role="option"
            aria-selected={index === highlight}
            className={cn("cursor-pointer truncate rounded-sm px-2 py-1", index === highlight && "bg-accent text-accent-foreground")}
            // mousedown, not click: the editor keeps focus and its selection.
            onMouseDown={(event) => {
              event.preventDefault();
              pick(option);
            }}
            onMouseEnter={() => setHighlight(index)}
          >
            @{option.label}
          </div>
        ))}
      </div>
    ) : null;

  return { wrapperRef, track, onKeyDown, close: () => setQuery(null), picker };
};
