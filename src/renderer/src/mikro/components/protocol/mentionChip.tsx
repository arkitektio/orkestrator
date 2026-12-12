import { Button } from "@/core/ui/button";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/core/ui/hover-card";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import { Trash2 } from "lucide-react";
import type { PlateEditor } from "platejs/react";
import { type ComponentType, type MutableRefObject, type ReactNode, useEffect, useState } from "react";
import type { Glyph } from "../entity/reagentIcons";

/**
 * What a protocol's text can name inline, and what writing it offers: "@" a
 * participant, "#" a value noted at each event. `items` are the declared ones
 * by key; while writing, `add` declares a new one and returns its key,
 * `Edit` draws what can be changed of one (in the chip's popover), `remove`
 * takes it out of the protocol and the text. `opening` holds the key whose
 * chip opens its popover as it appears: the one just made.
 */
export type MentionHost<T, D> = {
  items: ReadonlyMap<string, T>;
  add?: (draft: D) => string;
  Edit?: ComponentType<{ itemKey: string }>;
  remove?: (key: string) => void;
  opening?: MutableRefObject<string | null>;
};

/**
 * One mention in the text: a chip with its key. Written, a click opens what
 * can be changed of it; one naming nothing declared is marked and opens nothing.
 */
export const MentionChip = ({
  editor,
  itemKey,
  prefix,
  icon: Icon,
  title,
  missing,
  extra,
  label,
  peek,
  plain,
  host,
}: {
  editor: PlateEditor;
  itemKey: string;
  prefix: string;
  icon: Glyph;
  title: string;
  missing: boolean;
  extra?: ReactNode;
  /** What it reads as in place of its key: at an event, who filled it. */
  label?: ReactNode;
  /** Read (nothing to edit): what shows on hover, e.g. what a participant notes. */
  peek?: ReactNode;
  /** Read as running text (at an event: the entity's name, the value noted): no box, no icon, a dotted underline to hover. */
  plain?: boolean;
  host: Pick<MentionHost<unknown, unknown>, "Edit" | "remove" | "opening">;
}) => {
  const { Edit, remove, opening } = host;
  const [open, setOpen] = useState(false);
  // The chip of the one just made opens as soon as it names something declared.
  useEffect(() => {
    if (!Edit || missing || opening?.current !== itemKey) return;
    opening.current = null;
    setOpen(true);
  }, [Edit, missing, opening, itemKey]);
  // Renaming it from its own popover: for a moment the chip names the old key, which is gone. It stays open.
  const marked = missing && !open;

  const chip = (
    <span
      contentEditable={false}
      // A peek says more than the title would; the two would cover each other.
      title={peek && !Edit ? undefined : title}
      className={cn(
        plain
          ? "font-semibold underline decoration-muted-foreground/40 decoration-dotted underline-offset-4"
          : "mx-0.5 inline-flex items-center gap-1 rounded-md border px-1.5 align-baseline text-[0.92em] font-medium",
        !plain && (marked ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-primary/30 bg-primary/10"),
        Edit && !marked && "cursor-pointer hover:bg-primary/20",
      )}
    >
      {!plain && <Icon className="size-3.5 shrink-0" />}
      {label ?? (
        <>
          {prefix}
          {itemKey}
        </>
      )}
      {extra}
    </span>
  );
  if (!Edit) {
    if (!peek || missing) return chip;
    return (
      <HoverCard openDelay={150} closeDelay={80}>
        <HoverCardTrigger asChild>{chip}</HoverCardTrigger>
        <HoverCardContent align="start" className="w-72 p-3 text-sm">
          {peek}
        </HoverCardContent>
      </HoverCard>
    );
  }

  return (
    <Popover open={open} onOpenChange={(next) => setOpen(next ? open || !missing : false)}>
      <PopoverTrigger asChild>{chip}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-80 gap-3 p-3"
        // Its first field takes the caret; the editor lets go of it first, or Slate puts the
        // page's selection back into the text on its next render and typed keys land there.
        onOpenAutoFocus={() => editor.tf.blur()}
        // The editor taking the caret back must not close it; a click elsewhere or Escape does.
        onFocusOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          editor.tf.focus();
        }}
      >
        <Edit itemKey={itemKey} />
        {remove && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-self-start text-muted-foreground"
            onClick={() => {
              setOpen(false);
              remove(itemKey);
            }}
          >
            <Trash2 className="mr-1 h-3 w-3" /> Remove from the protocol
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
};

/** Take every mention of `key` out of the text. */
export const removeMentions = (editor: PlateEditor, type: string, field: string, key: string) =>
  editor.tf.removeNodes({ at: [], match: (n) => (n as Record<string, unknown>).type === type && (n as Record<string, unknown>)[field] === key });

/** Point every mention of `from` at `to`. */
export const renameMentionsOf = (editor: PlateEditor, type: string, field: string, from: string, to: string) =>
  editor.tf.setNodes({ [field]: to } as never, { at: [], match: (n) => (n as Record<string, unknown>).type === type && (n as Record<string, unknown>)[field] === from });

/** Every key mentions of `type` name in a document, nested blocks included. */
export const keysMentioned = (nodes: readonly unknown[], type: string, field: string): Set<string> => {
  const found = new Set<string>();
  const walk = (list: readonly unknown[]) => {
    for (const node of list) {
      if (!node || typeof node !== "object") continue;
      const element = node as Record<string, unknown>;
      if (element.type === type && typeof element[field] === "string" && element[field]) found.add(element[field] as string);
      if (Array.isArray(element.children)) walk(element.children);
    }
  };
  walk(nodes);
  return found;
};

/**
 * Put a mention where the caret is, a space after it. `focus: false` for one
 * whose chip opens its popover: a focus here lands late (Slate retries it
 * until it has drawn the new node) and would take the caret from the popover.
 */
export const insertMentionNode = (editor: PlateEditor, node: Record<string, unknown>, { focus = true }: { focus?: boolean } = {}) => {
  editor.tf.insertNodes([{ ...node, children: [{ text: "" }] } as never, { text: " " } as never], { select: true });
  if (focus) editor.tf.focus();
};
