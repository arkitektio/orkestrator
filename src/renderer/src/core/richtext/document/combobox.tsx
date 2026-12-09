import { cn } from "@/core/util/utils";
import { autoUpdate, flip, FloatingPortal, offset, shift, size, useFloating } from "@floating-ui/react";
import { filterWords } from "@platejs/combobox";
import { useComboboxInput, useHTMLInputCursorState } from "@platejs/combobox/react";
import type { LucideIcon } from "lucide-react";
import type { PointRef, TElement } from "platejs";
import { useEditorRef } from "platejs/react";
import React, { type ComponentType, useEffect, useMemo, useRef, useState } from "react";

/** One row of an inline menu: what it says, where it is filed, what picking it does. */
export type ComboboxItem = {
  id: string;
  label: string;
  group?: string;
  icon?: LucideIcon | ComponentType<{ className?: string }>;
  description?: string;
  keywords?: readonly string[];
  /** Runs after the typed trigger and query are gone from the text. */
  onSelect: () => void;
  /** Picking it opens something that takes the caret (a popover): the text does not take it back. */
  takesFocus?: boolean;
};

const matches = (item: ComboboxItem, query: string) =>
  !query || [item.label, ...(item.keywords ?? [])].some((word) => filterWords(word, query));

/**
 * The menu a trigger character opens in the text ("/", later "@"): the
 * trigger and what is typed after it, in a small input that takes the caret,
 * and the matching rows under it. Arrows move, Enter or Tab picks, Escape
 * (or leaving) puts the typed text back as plain text; Backspace past the
 * trigger removes it.
 *
 * `element` is the combobox input node the trigger plugin inserted. Rows are
 * filtered by label and keywords unless `filter` is false (a caller that
 * queries a server filters itself, from `onQueryChange`).
 */
export const InlineCombobox = ({
  element,
  trigger,
  items,
  filter = true,
  onQueryChange,
  loading,
  empty = "Nothing matches",
}: {
  element: TElement;
  trigger: string;
  items: readonly ComboboxItem[];
  filter?: boolean;
  onQueryChange?: (query: string) => void;
  loading?: boolean;
  empty?: string;
}) => {
  const editor = useEditorRef();
  const inputRef = useRef<HTMLInputElement>(null);
  const cursorState = useHTMLInputCursorState(inputRef);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  // Where the trigger sat, so a cancelled menu can put its text back there.
  const insertAt = useRef<PointRef | null>(null);
  useEffect(() => {
    const path = editor.api.findPath(element);
    const point = path && editor.api.before(path);
    if (!point) return;
    const ref = editor.api.pointRef(point);
    insertAt.current = ref;
    return () => {
      ref.unref();
      if (insertAt.current === ref) insertAt.current = null;
    };
  }, [editor, element]);

  const { props: inputProps, removeInput } = useComboboxInput({
    ref: inputRef,
    autoFocus: true,
    cancelInputOnBlur: true,
    cursorState,
    onCancelInput: (cause) => {
      if (cause !== "backspace") editor.tf.insertText(trigger + query, { at: insertAt.current?.current ?? undefined });
      if (cause === "arrowLeft" || cause === "arrowRight") editor.tf.move({ distance: 1, reverse: cause === "arrowLeft" });
    },
  });

  const shown = useMemo(() => (filter ? items.filter((item) => matches(item, query)) : items), [items, filter, query]);
  useEffect(() => setActive(0), [query, shown.length]);

  const { refs, floatingStyles } = useFloating({
    placement: "bottom-start",
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({ padding: 8, apply: ({ availableHeight, elements }) => void (elements.floating.style.maxHeight = `${Math.min(availableHeight, 320)}px`) }),
    ],
  });

  const pick = (item: ComboboxItem | undefined) => {
    if (!item) return;
    removeInput(!item.takesFocus);
    item.onSelect();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!shown.length) return;
      setActive((index) => (index + (event.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length);
      return;
    }
    if ((event.key === "Enter" || event.key === "Tab") && shown.length) {
      event.preventDefault();
      pick(shown[active]);
      return;
    }
    inputProps.onKeyDown(event);
  };

  let lastGroup: string | undefined;
  return (
    // `data-slate-editor` makes this its own island: Slate leaves the input's caret alone. Without it,
    // the page's selection (on this span while the input has focus) reads to Slate as a caret on a
    // void node, and every selection change puts it back into the text: typed keys then go nowhere.
    <span contentEditable={false} data-slate-editor className="inline-flex items-baseline">
      <span className="text-muted-foreground">{trigger}</span>
      <input
        ref={(node) => {
          inputRef.current = node;
          refs.setReference(node);
        }}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          onQueryChange?.(event.target.value);
        }}
        onBlur={inputProps.onBlur}
        onKeyDown={onKeyDown}
        className="min-w-2 bg-transparent outline-none"
        style={{ width: `${Math.max(1, query.length) + 0.5}ch` }}
        aria-autocomplete="list"
        aria-expanded
        role="combobox"
      />
      <FloatingPortal>
        <div
          ref={refs.setFloating}
          style={floatingStyles}
          role="listbox"
          className="z-[100] w-64 overflow-y-auto rounded-md border border-border bg-popover p-1 text-sm text-popover-foreground shadow-md"
          // Keep the caret in the input while a row is clicked.
          onMouseDown={(event) => event.preventDefault()}
        >
          {shown.length === 0 && <div className="px-2 py-1.5 text-muted-foreground">{loading ? "Searching…" : empty}</div>}
          {shown.map((item, index) => {
            const heading = item.group && item.group !== lastGroup ? item.group : undefined;
            lastGroup = item.group;
            const Icon = item.icon;
            return (
              <React.Fragment key={item.id}>
                {heading && <div className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{heading}</div>}
                <div
                  role="option"
                  aria-selected={index === active}
                  className={cn("flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5", index === active && "bg-accent text-accent-foreground")}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => pick(item)}
                  ref={(node) => {
                    if (index === active) node?.scrollIntoView({ block: "nearest" });
                  }}
                >
                  {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.description && <span className="truncate text-xs text-muted-foreground">{item.description}</span>}
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </FloatingPortal>
    </span>
  );
};
