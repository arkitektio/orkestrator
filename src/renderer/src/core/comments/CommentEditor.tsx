import { reportErrorAs } from "@/core/notify";
import { BlockTool, LinkTool, MarkTool, PROSE, useRichTextEditor } from "@/core/richtext/RichText";
import type { RichNode } from "@/core/richtext/nodes";
import { Button } from "@/core/ui/button";
import { cn } from "@/core/util/utils";
import { Bold, Code, Italic, Quote, Send } from "lucide-react";
import { KEYS } from "platejs";
import { Plate, PlateContent } from "platejs/react";
import { useState } from "react";
import { type CommentBody, isBlank } from "./body";
import { EDIT_MENTION_PLUGINS, useMentionPicker } from "./mentions";

const IS_MAC = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);

/**
 * Writing a comment: text with bold, italic, code, quotes and links, and
 * "@" for a person. ⌘/Ctrl+Enter sends. A failed send keeps the text, so it
 * can go again; a sent one clears the box (or the caller unmounts it).
 */
export const CommentEditor = ({
  onSubmit,
  initial,
  placeholder = "Write a comment…",
  submitLabel = "Send",
  onCancel,
  autoFocus,
  errorTitle = "Couldn't post the comment",
  className,
}: {
  onSubmit: (body: CommentBody) => Promise<unknown>;
  initial?: RichNode[];
  placeholder?: string;
  submitLabel?: string;
  onCancel?: () => void;
  autoFocus?: boolean;
  errorTitle?: string;
  className?: string;
}) => {
  const editor = useRichTextEditor(initial, autoFocus ? "end" : undefined, EDIT_MENTION_PLUGINS);
  const mentions = useMentionPicker(editor);
  const [blank, setBlank] = useState(() => isBlank((initial ?? []) as RichNode[]));
  const [saving, setSaving] = useState(false);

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
      <div ref={mentions.wrapperRef} className={cn("relative rounded-lg border bg-background/40", className)}>
        <PlateContent
          autoFocus={autoFocus}
          placeholder={placeholder}
          className={cn("min-h-16 px-3 py-2", PROSE)}
          onKeyDown={(event) => {
            if (mentions.onKeyDown(event)) return;
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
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
        <div className="flex items-center gap-0.5 border-t px-1.5 py-1">
          <MarkTool mark={KEYS.bold} icon={Bold} label="Bold (⌘B)" />
          <MarkTool mark={KEYS.italic} icon={Italic} label="Italic (⌘I)" />
          <MarkTool mark={KEYS.code} icon={Code} label="Code" />
          <BlockTool type={KEYS.blockquote} icon={Quote} label="Quote" />
          <LinkTool />
          <div className="flex-1" />
          {onCancel && (
            <Button type="button" size="sm" variant="ghost" className="h-7" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            className="h-7"
            disabled={saving || blank}
            onClick={send}
            title={`${submitLabel} (${IS_MAC ? "⌘" : "Ctrl"}+Enter)`}
          >
            <Send className="mr-1 h-3.5 w-3.5" />
            {saving ? "Sending…" : submitLabel}
          </Button>
        </div>
      </div>
    </Plate>
  );
};
