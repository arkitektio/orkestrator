import { cn } from "@/core/util/utils";
import { useRef, useState } from "react";

/**
 * A name being typed in place, as a file manager does it: the text arrives
 * selected (without an extension's dot part, so "cells.czi" selects "cells"),
 * Enter or leaving the field commits, Escape gives up.
 *
 * `onCommit` gets the trimmed name, or nothing happens when it is empty or
 * unchanged — then `onCancel` runs instead. It stays mounted while the commit
 * is in flight (disabled), so a failure can leave it open with the name kept.
 */
export const InlineNameInput = (props: {
  initial: string;
  /** Resolves when done; a rejection keeps the field open. */
  onCommit: (name: string) => Promise<unknown>;
  onCancel: () => void;
  /** Select only the part before the last dot (files). */
  keepExtension?: boolean;
  className?: string;
  "aria-label": string;
}) => {
  const [draft, setDraft] = useState(props.initial);
  const [busy, setBusy] = useState(false);
  // Escape unmounts the input, and the blur on the way out must not commit.
  const settled = useRef(false);

  const commit = async () => {
    if (settled.current || busy) return;
    const name = draft.trim();
    if (!name || name === props.initial.trim()) {
      settled.current = true;
      props.onCancel();
      return;
    }
    setBusy(true);
    try {
      await props.onCommit(name);
      settled.current = true;
    } catch {
      // The caller reported it; keep what was typed so it can be fixed.
      setBusy(false);
    }
  };

  return (
    <input
      autoFocus
      aria-label={props["aria-label"]}
      value={draft}
      disabled={busy}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={(event) => {
        const input = event.currentTarget;
        const dot = props.keepExtension ? input.value.lastIndexOf(".") : -1;
        input.setSelectionRange(0, dot > 0 ? dot : input.value.length);
      }}
      onBlur={() => void commit()}
      // Typing here is typing, not driving the explorer: its keys stay out.
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          void commit();
        } else if (event.key === "Escape") {
          event.preventDefault();
          settled.current = true;
          props.onCancel();
        }
      }}
      // The row under it selects and opens on click; the field is neither.
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      draggable={false}
      onDragStart={(event) => event.preventDefault()}
      className={cn(
        "w-full min-w-0 rounded-sm bg-background px-1 text-sm font-medium text-foreground outline-none ring-1 ring-ring",
        busy && "opacity-60",
        props.className,
      )}
    />
  );
};
