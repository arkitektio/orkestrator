import { reportErrorAs } from "@/core/notify";
import { BlockTool, LinkTool, MarkTool, PROSE, useRichTextEditor } from "@/core/richtext/RichText";
import type { RichNode } from "@/core/richtext/nodes";
import { Button } from "@/core/ui/button";
import { EmojiPicker } from "@/core/ui/emoji-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import { ArrowUp, Bold, Code, Italic, Quote, Send, SmilePlus, Type } from "lucide-react";
import { KEYS } from "platejs";
import { Plate, PlateContent } from "platejs/react";
import { useRef, useState } from "react";
import { type CommentBody, isBlank } from "./body";
import { EDIT_MENTION_PLUGINS, useMentionPicker } from "./mentions";

/**
 * Writing a comment, in the chat's composer: a rounded box, the text above and
 * a bar below with formatting (bold, italic, code, quote, link) behind "Aa",
 * emoji, and Send. Enter sends, Shift+Enter breaks the line, "@" names a
 * person, Escape cancels. A failed send keeps the text, so it can go again; a
 * sent one clears the box (or the caller unmounts it). `compact`: a reply or
 * an edit, one line tall to start. `collapsible`: one line with a send arrow
 * until it is focused or holds something; then the box and its bar.
 */
export const CommentEditor = ({
  onSubmit,
  initial,
  placeholder = "Write a comment…",
  submitLabel = "Send",
  onCancel,
  autoFocus,
  compact,
  collapsible,
  errorTitle = "Couldn't post the comment",
  className,
}: {
  onSubmit: (body: CommentBody) => Promise<unknown>;
  initial?: RichNode[];
  placeholder?: string;
  submitLabel?: string;
  onCancel?: () => void;
  autoFocus?: boolean;
  compact?: boolean;
  collapsible?: boolean;
  errorTitle?: string;
  className?: string;
}) => {
  const editor = useRichTextEditor(initial, autoFocus ? "end" : undefined, EDIT_MENTION_PLUGINS);
  const mentions = useMentionPicker(editor);
  const [blank, setBlank] = useState(() => isBlank((initial ?? []) as RichNode[]));
  const [saving, setSaving] = useState(false);
  const [focused, setFocused] = useState(false);
  // A formatting or emoji popover takes the focus out of the box: it stays open meanwhile.
  const [toolOpen, setToolOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  const expanded = !collapsible || focused || !blank || toolOpen || emojiOpen;

  const send = () => {
    const body = editor.children as CommentBody;
    if (saving || isBlank(body)) return;
    setSaving(true);
    onSubmit(body)
      .then(() => {
        if (!initial) editor.tf.reset();
      })
      .catch(reportErrorAs(errorTitle))
      .finally(() => setSaving(false));
  };

  return (
    <Plate
      editor={editor}
      onSelectionChange={mentions.track}
      onValueChange={({ value }) => {
        mentions.track();
        setBlank(isBlank(value as RichNode[]));
      }}
    >
      <div
        ref={(node) => {
          box.current = node;
          mentions.wrapperRef.current = node;
        }}
        className={cn("relative flex w-full rounded-2xl border bg-background shadow-sm", expanded ? "flex-col" : "items-center", className)}
        onFocus={() => setFocused(true)}
        onBlur={(event) => {
          if (!box.current?.contains(event.relatedTarget as Node | null)) setFocused(false);
        }}
      >
        <PlateContent
          autoFocus={autoFocus}
          placeholder={collapsible ? `${placeholder.replace(/…$/, "")}… (@ to mention)` : placeholder}
          className={cn(
            "max-h-[220px] w-full min-w-0 overflow-y-auto px-4 focus-visible:outline-none",
            // The placeholder is drawn absolutely, so a wrapped one spills out of a narrow box
            // (a sidebar) and scrolls it: one line, cut with an ellipsis.
            "[&_[data-slate-placeholder]]:truncate",
            PROSE,
            !expanded ? "py-2" : compact ? "min-h-10 py-2" : "min-h-[72px] py-3",
          )}
          onKeyDown={(event) => {
            if (mentions.onKeyDown(event)) return;
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send();
            }
            if (event.key === "Escape" && onCancel) {
              event.preventDefault();
              onCancel();
            }
          }}
          onBlur={mentions.close}
        />
        {mentions.picker}
        {!expanded && (
          <Button type="button" size="icon" variant="ghost" className="mr-1 h-7 w-7 shrink-0 rounded-full text-muted-foreground" disabled aria-label={submitLabel}>
            <ArrowUp className="h-4 w-4" />
          </Button>
        )}
        {expanded && (
        <div className="@container flex items-center gap-1 rounded-b-2xl border-t bg-muted/20 px-2 py-1.5">
          <Popover onOpenChange={setToolOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground" title="Formatting">
                <Type className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" side="top" className="flex w-auto flex-row items-center gap-0.5 p-1" onOpenAutoFocus={(event) => event.preventDefault()}>
              <MarkTool mark={KEYS.bold} icon={Bold} label="Bold (⌘B)" />
              <MarkTool mark={KEYS.italic} icon={Italic} label="Italic (⌘I)" />
              <MarkTool mark={KEYS.code} icon={Code} label="Code" />
              <BlockTool type={KEYS.blockquote} icon={Quote} label="Quote" />
              <LinkTool />
            </PopoverContent>
          </Popover>
          <EmojiPicker
            onOpenChange={setEmojiOpen}
            onChange={(value) => {
              editor.tf.insertText(value);
              editor.tf.focus();
            }}
          >
            <Button type="button" variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground" title="Emoji">
              <SmilePlus className="h-4 w-4" />
            </Button>
          </EmojiPicker>
          <div className="flex-1" />
          {onCancel && (
            <Button type="button" size="sm" variant="ghost" className="h-7 rounded-xl px-2 text-xs" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="button" size="sm" className="h-7 rounded-xl px-2.5 text-xs" disabled={saving || blank} onClick={send} title={`${submitLabel} (Enter)`}>
            <Send className="mr-1.5 h-3.5 w-3.5" />
            {saving ? "Sending…" : submitLabel}
          </Button>
        </div>
        )}
      </div>
    </Plate>
  );
};
